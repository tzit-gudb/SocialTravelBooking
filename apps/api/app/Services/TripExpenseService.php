<?php

namespace App\Services;

use App\Models\TripExpense;
use App\Models\TripItinerary;
use App\Models\User;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class TripExpenseService
{
    /**
     * Lấy danh sách khoản chi, thành viên và bảng tính quyết toán tối giản (ai cần trả ai bao nhiêu).
     *
     * @return array<string, mixed>
     */
    public function getSummary(TripItinerary $itinerary): array
    {
        $members = $this->resolveMembers($itinerary);
        $expenses = $itinerary->expenses()->get();

        $totalSpent = 0;
        $paidMap = [];
        $owedMap = [];
        foreach ($members as $m) {
            $paidMap[$m['name']] = 0.0;
            $owedMap[$m['name']] = 0.0;
        }

        $formatted = $expenses->map(function (TripExpense $exp) use (&$totalSpent, &$paidMap, &$owedMap, $members) {
            $amt = (int) $exp->amount_vnd;
            $totalSpent += $amt;

            $payer = trim((string) $exp->paid_by);
            if (! array_key_exists($payer, $paidMap)) {
                $paidMap[$payer] = 0.0;
                $owedMap[$payer] = 0.0;
            }
            $paidMap[$payer] += $amt;

            $splitType = $exp->split_type === 'custom' ? 'custom' : 'equal';
            $splitBetween = $exp->split_between;

            if ($splitType === 'custom' && is_array($splitBetween) && ! array_is_list($splitBetween)) {
                foreach ($splitBetween as $memberName => $shareVal) {
                    $mn = trim((string) $memberName);
                    if ($mn === '') {
                        continue;
                    }
                    if (! array_key_exists($mn, $owedMap)) {
                        $paidMap[$mn] = 0.0;
                        $owedMap[$mn] = 0.0;
                    }
                    $owedMap[$mn] += max(0.0, (float) $shareVal);
                }
            } else {
                $targets = is_array($splitBetween) && count($splitBetween) > 0
                    ? array_values(array_filter(array_map('strval', $splitBetween)))
                    : array_column($members, 'name');
                if ($targets === []) {
                    $targets = [$payer];
                }
                $each = $amt / count($targets);
                foreach ($targets as $t) {
                    if (! array_key_exists($t, $owedMap)) {
                        $paidMap[$t] = 0.0;
                        $owedMap[$t] = 0.0;
                    }
                    $owedMap[$t] += $each;
                }
            }

            return $this->formatExpense($exp);
        })->values()->all();

        // Tính số dư ròng từng thành viên (+ = được nhận lại, - = cần trả thêm)
        $balances = [];
        $creditors = [];
        $debtors = [];
        foreach ($paidMap as $name => $paid) {
            $owed = $owedMap[$name] ?? 0.0;
            $net = round($paid - $owed);
            $balances[] = [
                'name' => $name,
                'paid_vnd' => (int) round($paid),
                'owed_vnd' => (int) round($owed),
                'net_vnd' => (int) $net,
            ];
            if ($net > 500) {
                $creditors[] = ['name' => $name, 'amount' => (int) $net];
            } elseif ($net < -500) {
                $debtors[] = ['name' => $name, 'amount' => (int) abs($net)];
            }
        }

        // Thuật toán greedy tối giản số lượng giao dịch chuyển khoản
        usort($creditors, fn ($a, $b) => $b['amount'] <=> $a['amount']);
        usort($debtors, fn ($a, $b) => $b['amount'] <=> $a['amount']);

        $settlements = [];
        $ci = 0;
        $di = 0;
        while ($ci < count($creditors) && $di < count($debtors)) {
            $transfer = min($creditors[$ci]['amount'], $debtors[$di]['amount']);
            if ($transfer > 0) {
                $settlements[] = [
                    'from' => $debtors[$di]['name'],
                    'to' => $creditors[$ci]['name'],
                    'amount_vnd' => (int) $transfer,
                ];
            }
            $creditors[$ci]['amount'] -= $transfer;
            $debtors[$di]['amount'] -= $transfer;
            if ($creditors[$ci]['amount'] <= 0) {
                $ci++;
            }
            if ($debtors[$di]['amount'] <= 0) {
                $di++;
            }
        }

        $memberCount = max(1, count($members) > 0 ? count($members) : count($paidMap));

        // Thống kê theo danh mục & theo thành viên đã chi (phục vụ Biểu đồ tròn Donut)
        $catTotals = [];
        foreach ($expenses as $exp) {
            $catKey = (string) ($exp->category ?: 'other');
            $catTotals[$catKey] = ($catTotals[$catKey] ?? 0) + (int) $exp->amount_vnd;
        }
        arsort($catTotals);
        $categoryBreakdown = [];
        foreach ($catTotals as $catKey => $amt) {
            $categoryBreakdown[] = [
                'category' => $catKey,
                'amount_vnd' => (int) $amt,
                'percentage' => $totalSpent > 0 ? round(($amt / $totalSpent) * 100, 1) : 0.0,
            ];
        }

        $memberBreakdown = [];
        foreach ($paidMap as $name => $paid) {
            if ($paid <= 0) {
                continue;
            }
            $memberBreakdown[] = [
                'name' => $name,
                'amount_vnd' => (int) round($paid),
                'percentage' => $totalSpent > 0 ? round(($paid / $totalSpent) * 100, 1) : 0.0,
            ];
        }
        usort($memberBreakdown, fn ($a, $b) => $b['amount_vnd'] <=> $a['amount_vnd']);

        return [
            'members' => $members,
            'total_spent_vnd' => $totalSpent,
            'average_per_member_vnd' => count($members) > 0 || count($paidMap) > 0
                ? (int) round($totalSpent / $memberCount)
                : 0,
            'expenses_count' => count($formatted),
            'category_breakdown' => $categoryBreakdown,
            'member_breakdown' => $memberBreakdown,
            'balances' => $balances,
            'settlements' => $settlements,
            'expenses' => $formatted,
        ];
    }

    /**
     * @param  array<int, string|array<string, mixed>>  $rawMembers
     * @return array<int, array{id: string, name: string}>
     */
    public function updateMembers(TripItinerary $itinerary, array $rawMembers): array
    {
        $clean = [];
        $seen = [];
        foreach ($rawMembers as $idx => $m) {
            $name = is_array($m) ? trim((string) ($m['name'] ?? '')) : trim((string) $m);
            if ($name === '' || in_array(mb_strtolower($name), $seen, true)) {
                continue;
            }
            $seen[] = mb_strtolower($name);
            $clean[] = [
                'id' => is_array($m) && ! empty($m['id']) ? (string) $m['id'] : 'm'.($idx + 1),
                'name' => $name,
            ];
        }

        if ($clean === []) {
            $clean = [['id' => 'm1', 'name' => 'Tôi']];
        }

        $itinerary->members = $clean;
        $itinerary->save();

        return $clean;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function addExpense(User $user, TripItinerary $itinerary, array $data): array
    {
        $members = $this->resolveMembers($itinerary);
        $memberNames = array_column($members, 'name');
        $paidBy = trim((string) $data['paid_by']);

        if ($paidBy !== '' && ! in_array($paidBy, $memberNames, true)) {
            $members[] = ['id' => 'm'.(count($members) + 1), 'name' => $paidBy];
            $itinerary->members = $members;
            $itinerary->save();
        }

        $splitType = ($data['split_type'] ?? 'equal') === 'custom' ? 'custom' : 'equal';
        $splitBetween = $data['split_between'] ?? array_column($members, 'name');

        TripExpense::query()->create([
            'itinerary_id' => $itinerary->id,
            'user_id' => $user->id,
            'title' => trim((string) $data['title']),
            'category' => (string) ($data['category'] ?? 'food'),
            'amount_vnd' => max(0, (int) $data['amount_vnd']),
            'expense_date' => $data['expense_date'] ?? null,
            'day_number' => isset($data['day_number']) ? (int) $data['day_number'] : null,
            'paid_by' => $paidBy,
            'split_type' => $splitType,
            'split_between' => $splitBetween,
            'is_settled' => (bool) ($data['is_settled'] ?? false),
            'notes' => isset($data['notes']) ? trim((string) $data['notes']) : null,
        ]);

        return $this->getSummary($itinerary->fresh());
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function updateExpense(TripItinerary $itinerary, int $expenseId, array $data): array
    {
        $expense = TripExpense::query()->find($expenseId);
        if (! $expense) {
            throw new NotFoundHttpException('Không tìm thấy khoản chi.');
        }
        if ((int) $expense->itinerary_id !== (int) $itinerary->id) {
            throw new AccessDeniedHttpException('Khoản chi không thuộc lịch trình này.');
        }

        $expense->fill(array_intersect_key($data, array_flip([
            'title',
            'category',
            'amount_vnd',
            'expense_date',
            'day_number',
            'paid_by',
            'split_type',
            'split_between',
            'is_settled',
            'notes',
        ])))->save();

        return $this->getSummary($itinerary->fresh());
    }

    /**
     * @return array<string, mixed>
     */
    public function deleteExpense(TripItinerary $itinerary, int $expenseId): array
    {
        $expense = TripExpense::query()->find($expenseId);
        if (! $expense) {
            throw new NotFoundHttpException('Không tìm thấy khoản chi.');
        }
        if ((int) $expense->itinerary_id !== (int) $itinerary->id) {
            throw new AccessDeniedHttpException('Khoản chi không thuộc lịch trình này.');
        }
        $expense->delete();

        return $this->getSummary($itinerary->fresh());
    }

    /**
     * @return array<int, array{id: string, name: string}>
     */
    public function resolveMembers(TripItinerary $itinerary): array
    {
        if (is_array($itinerary->members) && count($itinerary->members) > 0) {
            return array_values(array_map(function ($m, $i) {
                return [
                    'id' => is_array($m) && ! empty($m['id']) ? (string) $m['id'] : 'm'.($i + 1),
                    'name' => is_array($m) ? (string) ($m['name'] ?? 'Thành viên '.($i + 1)) : (string) $m,
                ];
            }, $itinerary->members, array_keys($itinerary->members)));
        }

        // Không tự động sinh thành viên mặc định — để người dùng tự chủ động thêm thành viên nhóm
        return [];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatExpense(TripExpense $exp): array
    {
        return [
            'id' => $exp->id,
            'title' => $exp->title,
            'category' => $exp->category,
            'amount_vnd' => (int) $exp->amount_vnd,
            'expense_date' => $exp->expense_date?->format('Y-m-d'),
            'day_number' => $exp->day_number,
            'paid_by' => $exp->paid_by,
            'split_type' => $exp->split_type,
            'split_between' => $exp->split_between ?? [],
            'is_settled' => (bool) $exp->is_settled,
            'notes' => $exp->notes,
            'created_at' => $exp->created_at?->toIso8601String(),
        ];
    }
}

<?php

namespace Database\Seeders;

use App\Enums\ServiceStatus;
use App\Models\Booking;
use App\Models\Coupon;
use App\Models\Payment;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\ServicePromotion;
use App\Models\User;
use App\Models\Wallet;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class RichBookingsAndRevenueSeeder extends Seeder
{
    public const TOTAL_BOOKINGS = 1200;

    private const CODE_PREFIX = 'STB-R26-';

    /** @var array<int, string> */
    private const PAYMENT_METHODS = ['sepay', 'momo', 'vnpay', 'wallet', 'banking'];

    /** @var array<int, string> */
    private const SPECIAL_REQUESTS = [
        'Nhận phòng tầng cao, không gian yên tĩnh giúp mình nhé.',
        'Gia đình đi cùng 1 bé nhỏ, nhờ chuẩn bị thêm gối và khăn tắm.',
        'Mình sẽ đến khoảng 15:00, xin hỗ trợ check-in nhanh bằng QR.',
        'Ưu tiên phòng có cửa sổ hoặc ban công thoáng.',
        'Đoàn đi du lịch kỷ niệm, mong nhận được tư vấn quán ăn ngon gần đó.',
        null,
        null,
    ];

    /** @var array<int, string> */
    private const CANCEL_REASONS = [
        'Thay đổi lịch công tác đột xuất, xin hẹn dịp khác.',
        'Thành viên trong đoàn bị ốm nên phải dời kế hoạch chuyến đi.',
        'Điều chỉnh lịch trình di chuyển sang điểm đến khác.',
        'Thời tiết dự báo mưa bão vào ngày khởi hành.',
    ];

    public function run(): void
    {
        $now = Carbon::now();

        $tourists = User::query()
            ->where('email', 'like', 'tourist.%@stb.vn')
            ->with('touristProfile:id,user_id,name,phone_number')
            ->orderBy('id')
            ->get(['id', 'email']);

        if ($tourists->isEmpty()) {
            $this->command?->warn('Chưa có du khách từ RichTouristsSeeder. Hãy chạy RichTouristsSeeder trước.');

            return;
        }

        $services = Service::query()
            ->where('status', ServiceStatus::Active->value)
            ->with([
                'roomTypes' => fn ($q) => $q->where('status', 'active')->orderBy('base_price'),
            ])
            ->orderBy('id')
            ->get(['id', 'provider_id', 'type', 'name', 'base_price']);

        if ($services->isEmpty()) {
            $this->command?->warn('Không có dịch vụ active để tạo đơn đặt chỗ.');

            return;
        }

        $promotionsByService = ServicePromotion::query()
            ->where('is_active', true)
            ->with('holidayCampaign')
            ->get()
            ->groupBy('service_id');

        $coupons = Coupon::query()->orderBy('id')->get();
        $existingCodes = Booking::query()
            ->where('booking_code', 'like', self::CODE_PREFIX.'%')
            ->pluck('id', 'booking_code')
            ->all();

        $timestamps = $this->buildTimestampSchedule($now, self::TOTAL_BOOKINGS);
        $svcCount = $services->count();
        $touristCount = $tourists->count();
        $couponCount = $coupons->count();

        $newBookings = [];
        for ($i = 1; $i <= self::TOTAL_BOOKINGS; $i++) {
            $code = sprintf('%s%04d', self::CODE_PREFIX, $i);
            if (isset($existingCodes[$code])) {
                continue;
            }

            $service = $services[($i - 1) % $svcCount];
            $tourist = $tourists[(($i * 7 + intdiv($i, 3)) % $touristCount)];
            $createdAt = $timestamps[$i - 1];
            $status = $this->resolveStatus($i, $createdAt, $now);

            $isStay = in_array($service->type, ['hotel', 'homestay'], true);
            $roomType = null;
            if ($isStay && $service->roomTypes->isNotEmpty()) {
                $roomType = $service->roomTypes[$i % $service->roomTypes->count()];
            }

            $unitPrice = (float) ($roomType ? $roomType->base_price : $service->base_price);
            $quantity = $isStay ? (($i % 5 === 0) ? 2 : 1) : (($i % 4) + 1);
            $durationUnits = $isStay ? (($i % 3) + 1) : ($service->type === 'vehicle' ? (($i % 3) + 1) : 1);
            $subtotal = round($unitPrice * $quantity * $durationUnits, 2);

            // Khuyến mãi dịch vụ (nếu có)
            $promo = $promotionsByService->get($service->id)?->first();
            $promoDiscount = 0.0;
            $promoId = null;
            if ($promo && ($i % 2 === 0)) {
                $promoId = $promo->id;
                if ($promo->discount_type === 'fixed') {
                    $promoDiscount = min($subtotal * 0.4, (float) $promo->discount_value);
                } else {
                    $promoDiscount = round($subtotal * ((float) $promo->discount_value / 100));
                    $maxDisc = (float) ($promo->holidayCampaign?->max_discount ?? 0);
                    if ($maxDisc > 0) {
                        $promoDiscount = min($promoDiscount, $maxDisc);
                    }
                }
            }

            // Mã giảm giá (~24% đơn có áp dụng coupon hợp lệ)
            $couponId = null;
            $couponDiscount = 0.0;
            if ($couponCount > 0 && ($i % 4 === 1)) {
                $coupon = $coupons[$i % $couponCount];
                $minOrder = (float) ($coupon->min_order_amount ?? 0);
                if ($subtotal >= $minOrder) {
                    $couponId = $coupon->id;
                    $afterPromo = max(0, $subtotal - $promoDiscount);
                    if ($coupon->type === 'fixed') {
                        $couponDiscount = min($afterPromo * 0.5, (float) $coupon->discount_value);
                    } else {
                        $couponDiscount = round(min(600000, $afterPromo * ((float) $coupon->discount_value / 100)));
                    }
                }
            }

            $totalAmount = max(50000.0, round($subtotal - $promoDiscount - $couponDiscount, 2));
            $depositRate = $isStay ? (($i % 3 === 0) ? 30 : 100) : 100;
            $depositAmount = round($totalAmount * ($depositRate / 100), 2);
            $remainingAmount = max(0.0, round($totalAmount - $depositAmount, 2));

            [$startDate, $endDate, $checkedInAt, $checkoutRequestedAt, $cancelledAt, $cancelReason, $paymentExpiresAt] =
                $this->resolveLifecycleDates($status, $createdAt, $now, $durationUnits, $i);

            $contactName = $tourist->touristProfile?->name ?? 'Du khách STB';
            $contactPhone = $tourist->touristProfile?->phone_number ?? '0905000000';

            $newBookings[] = [
                'booking_code' => $code,
                'qr_checkin_token' => hash('sha256', 'stb-rich-2026-qr-'.$i),
                'user_id' => $tourist->id,
                'service_id' => $service->id,
                'provider_id' => $service->provider_id,
                'room_type_id' => $roomType?->id,
                'service_promotion_id' => $promoId,
                'coupon_id' => $couponId,
                'start_date' => $startDate->toDateString(),
                'end_date' => $endDate->toDateString(),
                'quantity' => $quantity,
                'duration_units' => $durationUnits,
                'checked_in_at' => $checkedInAt?->toDateTimeString(),
                'checkout_requested_at' => $checkoutRequestedAt?->toDateTimeString(),
                'unit_price' => $unitPrice,
                'subtotal' => $subtotal,
                'promotion_discount_amount' => $promoDiscount,
                'coupon_discount_amount' => $couponDiscount,
                'total_amount' => $totalAmount,
                'deposit_rate' => $depositRate,
                'deposit_amount' => $depositAmount,
                'remaining_amount' => $remainingAmount,
                'status' => $status,
                'payment_expires_at' => $paymentExpiresAt?->toDateTimeString(),
                'contact_name' => $contactName,
                'contact_phone' => $contactPhone,
                'contact_email' => $tourist->email,
                'special_requests' => self::SPECIAL_REQUESTS[$i % count(self::SPECIAL_REQUESTS)],
                'metadata' => json_encode([
                    'seeded_batch' => 'rich-defense-2026',
                    'adults' => $isStay ? min(4, $quantity * 2) : $quantity,
                    'children' => $i % 4 === 0 ? 1 : 0,
                ], JSON_UNESCAPED_UNICODE),
                'cancel_reason' => $cancelReason,
                'cancelled_at' => $cancelledAt?->toDateTimeString(),
                'created_at' => $createdAt->toDateTimeString(),
                'updated_at' => ($cancelledAt ?? $checkedInAt ?? $createdAt)->toDateTimeString(),
            ];
        }

        foreach (array_chunk($newBookings, 200) as $chunk) {
            DB::table('bookings')->insert($chunk);
        }

        // Lấy toàn bộ 1.200 booking STB-R26-% để đồng bộ payments & wallet_transactions idempotent
        $allSeededBookings = Booking::query()
            ->where('booking_code', 'like', self::CODE_PREFIX.'%')
            ->orderBy('id')
            ->get();

        $existingPayBookingIds = Payment::query()
            ->whereIn('booking_id', $allSeededBookings->pluck('id'))
            ->pluck('booking_id')
            ->flip()
            ->all();

        $newPayments = [];
        foreach ($allSeededBookings as $idx => $bk) {
            if (isset($existingPayBookingIds[$bk->id])) {
                continue;
            }

            $payStatus = match ($bk->status) {
                'completed', 'confirmed', 'checked_in' => 'paid',
                'refunded' => 'refunded',
                'cancelled' => ($idx % 2 === 0) ? 'failed' : 'refunded',
                default => 'pending',
            };

            $paidAmount = $bk->status === 'completed'
                ? (float) $bk->total_amount
                : (float) ($bk->deposit_amount > 0 ? $bk->deposit_amount : $bk->total_amount);

            $paidAt = in_array($payStatus, ['paid', 'refunded'], true)
                ? Carbon::parse($bk->created_at)->addMinutes(4 + ($idx % 12))
                : null;

            $method = self::PAYMENT_METHODS[$idx % count(self::PAYMENT_METHODS)];
            $newPayments[] = [
                'booking_id' => $bk->id,
                'payment_method' => $method,
                'amount' => $paidAmount,
                'currency' => 'VND',
                'transaction_code' => 'PAY-'.$bk->booking_code,
                'status' => $payStatus,
                'gateway_response' => json_encode([
                    'gateway' => $method,
                    'status' => $payStatus,
                    'booking_code' => $bk->booking_code,
                ]),
                'paid_at' => $paidAt?->toDateTimeString(),
                'created_at' => $bk->created_at->toDateTimeString(),
                'updated_at' => ($paidAt ?? $bk->created_at)->toDateTimeString(),
            ];
        }

        foreach (array_chunk($newPayments, 250) as $chunk) {
            DB::table('payments')->insert($chunk);
        }

        // Đồng bộ ví Provider (wallets + wallet_transactions) cho các đơn completed & Escrow cho confirmed
        $this->syncProviderWallets($allSeededBookings);

        // Đồng bộ lại services.total_bookings & coupons.used_count dựa trên dữ liệu thật trong DB
        DB::statement(<<<'SQL'
            UPDATE services s
            SET total_bookings = COALESCE(agg.cnt, 0)
            FROM (
                SELECT service_id, COUNT(*) AS cnt
                FROM bookings
                WHERE status IN ('confirmed', 'checked_in', 'completed')
                GROUP BY service_id
            ) agg
            WHERE s.id = agg.service_id
        SQL);

        DB::statement(<<<'SQL'
            UPDATE coupons c
            SET used_count = COALESCE(agg.cnt, 0)
            FROM (
                SELECT coupon_id, COUNT(*) AS cnt
                FROM bookings
                WHERE coupon_id IS NOT NULL AND status IN ('confirmed', 'checked_in', 'completed')
                GROUP BY coupon_id
            ) agg
            WHERE c.id = agg.coupon_id
        SQL);

        $this->command?->info(sprintf(
            'Đã đồng bộ %d bookings (%d tạo mới), %d payments mới và cập nhật ví 65 nhà cung cấp.',
            $allSeededBookings->count(),
            count($newBookings),
            count($newPayments)
        ));
    }

    /**
     * @return array<int, Carbon>
     */
    private function buildTimestampSchedule(Carbon $now, int $total): array
    {
        // 40 đơn năm 2025 + 1.160 đơn trải 12 tháng năm 2026 theo xu hướng tăng trưởng mạnh về cuối năm
        $buckets = [
            ['year' => 2025, 'month' => 7, 'count' => 6],
            ['year' => 2025, 'month' => 8, 'count' => 6],
            ['year' => 2025, 'month' => 9, 'count' => 7],
            ['year' => 2025, 'month' => 10, 'count' => 7],
            ['year' => 2025, 'month' => 11, 'count' => 7],
            ['year' => 2025, 'month' => 12, 'count' => 7],
            ['year' => 2026, 'month' => 1, 'count' => 52],
            ['year' => 2026, 'month' => 2, 'count' => 58],
            ['year' => 2026, 'month' => 3, 'count' => 66],
            ['year' => 2026, 'month' => 4, 'count' => 74],
            ['year' => 2026, 'month' => 5, 'count' => 82],
            ['year' => 2026, 'month' => 6, 'count' => 90],
            ['year' => 2026, 'month' => 7, 'count' => 98],
            ['year' => 2026, 'month' => 8, 'count' => 106],
            ['year' => 2026, 'month' => 9, 'count' => 112],
            ['year' => 2026, 'month' => 10, 'count' => 122],
            ['year' => 2026, 'month' => 11, 'count' => 132],
            ['year' => 2026, 'month' => 12, 'count' => 168],
        ];

        $dates = [];
        $seq = 0;
        foreach ($buckets as $b) {
            for ($k = 0; $k < $b['count']; $k++) {
                $seq++;
                if ($b['year'] === 2026 && $b['month'] === 12) {
                    // Nửa sau đặt trong 7 ngày gần nhất (10-16/12/2026) để biểu đồ 7d cực đẹp
                    $day = $k < 84
                        ? max(1, min($now->day, ($k % max(1, $now->day)) + 1))
                        : max(1, $now->day - ($k % 7));
                } else {
                    $daysInMonth = Carbon::create($b['year'], $b['month'], 1)->daysInMonth;
                    $day = (($seq * 11 + $k * 3) % $daysInMonth) + 1;
                }
                $hour = ($seq * 7) % 21 + 2;
                $min = ($seq * 17) % 60;
                $dt = Carbon::create($b['year'], $b['month'], $day, $hour, $min, 0);
                if ($dt->greaterThan($now)) {
                    $dt = $now->copy()->subHours(($seq % 10) + 1)->subMinutes($seq % 50);
                }
                $dates[] = $dt;
            }
        }

        // Xáo trộn deterministic theo vị trí để mọi dịch vụ (1..189) đều có đơn rải đều cả 12 tháng
        $shuffled = [];
        $count = count($dates);
        for ($i = 0; $i < $total; $i++) {
            $mappedIdx = ($i * 197 + 31) % $count;
            $shuffled[] = $dates[$mappedIdx];
        }

        return $shuffled;
    }

    private function resolveStatus(int $index, Carbon $createdAt, Carbon $now): string
    {
        $mod = ($index - 1) % 100;
        $daysAgo = $createdAt->diffInDays($now);

        // Đơn cũ hơn 20 ngày hầu hết đã kết thúc vòng đời (completed / cancelled / refunded)
        if ($daysAgo > 20) {
            if ($mod < 80) {
                return 'completed';
            }
            if ($mod < 92) {
                return 'cancelled';
            }

            return 'refunded';
        }

        // Đơn mới trong 20 ngày gần nhất đầy đủ cả 6 trạng thái để demo trực tiếp
        if ($mod < 30) {
            return 'completed';
        }
        if ($mod < 60) {
            return 'confirmed';
        }
        if ($mod < 75) {
            return 'checked_in';
        }
        if ($mod < 88) {
            return 'pending_payment';
        }
        if ($mod < 95) {
            return 'cancelled';
        }

        return 'refunded';
    }

    /**
     * @return array{0: Carbon, 1: Carbon, 2: ?Carbon, 3: ?Carbon, 4: ?Carbon, 5: ?string, 6: ?Carbon}
     */
    private function resolveLifecycleDates(string $status, Carbon $createdAt, Carbon $now, int $durationUnits, int $index): array
    {
        if ($status === 'completed') {
            $start = $createdAt->copy()->addDays(2 + ($index % 5))->startOfDay();
            $latestStart = $now->copy()->subDays($durationUnits + 1)->startOfDay();
            if ($start->greaterThan($latestStart)) {
                $start = $latestStart;
            }
            $end = $start->copy()->addDays($durationUnits);
            $checkedInAt = $start->copy()->setTime(14, 15);
            $checkoutReqAt = $end->copy()->setTime(11, 30);

            return [$start, $end, $checkedInAt, $checkoutReqAt, null, null, null];
        }

        if ($status === 'confirmed') {
            $start = $now->copy()->addDays(2 + ($index % 28))->startOfDay();
            $end = $start->copy()->addDays($durationUnits);

            return [$start, $end, null, null, null, null, null];
        }

        if ($status === 'checked_in') {
            $start = $now->copy()->subDays($index % 2)->startOfDay();
            $end = $start->copy()->addDays(max(1, $durationUnits));
            $checkedInAt = $start->copy()->setTime(14, 10);

            return [$start, $end, $checkedInAt, null, null, null, null];
        }

        if ($status === 'pending_payment') {
            $start = $now->copy()->addDays(4 + ($index % 20))->startOfDay();
            $end = $start->copy()->addDays($durationUnits);
            $expiresAt = $now->copy()->addMinutes(10 + ($index % 20));

            return [$start, $end, null, null, null, null, $expiresAt];
        }

        // cancelled | refunded
        $start = $createdAt->copy()->addDays(5 + ($index % 10))->startOfDay();
        $end = $start->copy()->addDays($durationUnits);
        $cancelledAt = $createdAt->copy()->addHours(4 + ($index % 36));
        if ($cancelledAt->greaterThan($now)) {
            $cancelledAt = $now->copy()->subMinutes(30);
        }
        $reason = self::CANCEL_REASONS[$index % count(self::CANCEL_REASONS)];

        return [$start, $end, null, null, $cancelledAt, $reason, null];
    }

    /**
     * @param  Collection<int, Booking>  $bookings
     */
    private function syncProviderWallets($bookings): void
    {
        $providerUserMap = ProviderProfile::query()->pluck('user_id', 'id')->all();
        $providerUserIds = array_values(array_unique($providerUserMap));

        // Bảo đảm mọi nhà cung cấp đều có ví
        $existingWallets = Wallet::whereIn('user_id', $providerUserIds)->pluck('id', 'user_id')->all();
        foreach ($providerUserIds as $uid) {
            if (! isset($existingWallets[$uid])) {
                $w = Wallet::create([
                    'user_id' => $uid,
                    'balance' => 0,
                    'locked_balance' => 0,
                    'currency' => 'VND',
                ]);
                $existingWallets[$uid] = $w->id;
            }
        }

        $existingRefs = DB::table('wallet_transactions')
            ->where('reference_id', 'like', 'WTX-'.self::CODE_PREFIX.'%')
            ->pluck('reference_id')
            ->flip()
            ->all();

        $walletBalances = Wallet::whereIn('id', array_values($existingWallets))
            ->pluck('balance', 'id')
            ->map(fn ($v) => (float) $v)
            ->all();

        $txRows = [];
        foreach ($bookings as $bk) {
            if ($bk->status !== 'completed') {
                continue;
            }
            $providerUserId = $providerUserMap[$bk->provider_id] ?? null;
            $walletId = $providerUserId ? ($existingWallets[$providerUserId] ?? null) : null;
            if (! $walletId) {
                continue;
            }

            $ref = 'WTX-'.$bk->booking_code;
            if (isset($existingRefs[$ref])) {
                continue;
            }

            // Đối tác thực nhận 90% (sau 10% phí nền tảng)
            $netPayout = round(((float) $bk->total_amount) * 0.90, 2);
            $before = $walletBalances[$walletId] ?? 0.0;
            $after = round($before + $netPayout, 2);
            $walletBalances[$walletId] = $after;

            $settledAt = Carbon::parse($bk->end_date)->setTime(13, 0);
            if ($settledAt->greaterThan(now())) {
                $settledAt = Carbon::parse($bk->created_at)->addHours(2);
            }

            $txRows[] = [
                'wallet_id' => $walletId,
                'type' => 'booking_payment',
                'amount' => $netPayout,
                'balance_before' => $before,
                'balance_after' => $after,
                'note' => "Giải ngân đơn {$bk->booking_code} (đã trừ 10% phí sàn)",
                'reference_id' => $ref,
                'created_at' => $settledAt->toDateTimeString(),
                'updated_at' => $settledAt->toDateTimeString(),
            ];
        }

        foreach (array_chunk($txRows, 250) as $chunk) {
            DB::table('wallet_transactions')->insert($chunk);
        }

        // Cập nhật balance và locked_balance (Escrow từ các đơn confirmed) cho ví của từng provider
        $escrowByProvider = DB::table('bookings')
            ->selectRaw('provider_id, COALESCE(SUM(deposit_amount), 0) AS escrow')
            ->where('status', 'confirmed')
            ->where('deposit_amount', '>', 0)
            ->groupBy('provider_id')
            ->pluck('escrow', 'provider_id')
            ->all();

        foreach ($providerUserMap as $providerId => $userId) {
            $walletId = $existingWallets[$userId] ?? null;
            if (! $walletId) {
                continue;
            }
            $locked = round((float) ($escrowByProvider[$providerId] ?? 0), 2);
            $balance = round((float) ($walletBalances[$walletId] ?? 0), 2);
            DB::table('wallets')->where('id', $walletId)->update([
                'balance' => $balance,
                'locked_balance' => $locked,
                'updated_at' => now()->toDateTimeString(),
            ]);
        }
    }
}

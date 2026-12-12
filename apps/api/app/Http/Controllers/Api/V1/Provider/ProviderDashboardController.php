<?php

namespace App\Http\Controllers\Api\V1\Provider;

use App\Enums\ServiceStatus;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Review;
use App\Models\Wallet;
use App\Services\AppCacheService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProviderDashboardController extends Controller
{
    private const CACHE_TTL_SECONDS = 60;

    /**
     * GET /api/v1/provider/dashboard
     * Tổng hợp KPI kinh doanh, ví/escrow, cơ cấu dịch vụ & đơn, 4 biểu đồ tương tác và danh sách tác vụ gần nhất cho Nhà cung cấp.
     */
    public function overview(Request $request): JsonResponse
    {
        $user = $request->user();
        $provider = $user?->providerProfile;

        if (! $provider) {
            return response()->json([
                'success' => false,
                'message' => 'Bạn chưa khởi tạo hồ sơ Nhà cung cấp dịch vụ.',
            ], 403);
        }

        $now = Carbon::now();
        $year = (int) $request->query('year', $now->year);
        $month = min(max((int) $request->query('month', $now->month), 1), 12);
        $period = (string) $request->query('period', '12m');
        $providerId = (int) $provider->id;
        $userId = (int) $user->id;

        $cacheKey = "overview:p{$providerId}:{$period}:{$year}:{$month}";

        $data = AppCacheService::remember(
            AppCacheService::NS_PROVIDER_DASHBOARD,
            $cacheKey,
            self::CACHE_TTL_SECONDS,
            function () use ($providerId, $userId, $period, $year, $month): array {
                [$kpis, $serviceBreakdown] = $this->aggregateKpisAndBreakdown($providerId, $userId);

                $charts = [
                    'revenue' => $this->buildMetricSeries($providerId, 'revenue', $period, $year, $month),
                    'bookings' => $this->buildMetricSeries($providerId, 'bookings', $period, $year, $month),
                    'guests' => $this->buildMetricSeries($providerId, 'guests', $period, $year, $month),
                    'reviews' => $this->buildMetricSeries($providerId, 'reviews', $period, $year, $month),
                ];

                $recentBookings = Booking::query()
                    ->where('provider_id', $providerId)
                    ->with(['service:id,name,type'])
                    ->orderByRaw("CASE WHEN status IN ('confirmed', 'checked_in') THEN 0 ELSE 1 END")
                    ->latest('created_at')
                    ->limit(5)
                    ->get()
                    ->map(fn (Booking $b) => [
                        'id' => $b->id,
                        'booking_code' => $b->booking_code,
                        'contact_name' => $b->contact_name,
                        'contact_phone' => $b->contact_phone,
                        'service_name' => $b->service?->name ?? 'Dịch vụ',
                        'service_type' => $b->service?->type ?? 'tour',
                        'start_date' => $b->start_date?->toDateString(),
                        'end_date' => $b->end_date?->toDateString(),
                        'quantity' => (int) $b->quantity,
                        'total_amount' => (float) $b->total_amount,
                        'status' => $b->status,
                        'checkout_requested_at' => $b->checkout_requested_at?->toIso8601String(),
                        'created_at' => $b->created_at?->toIso8601String(),
                    ])
                    ->values()
                    ->all();

                $recentUnrepliedReviews = Review::query()
                    ->whereHas('service', fn ($q) => $q->where('provider_id', $providerId))
                    ->where('is_hidden', false)
                    ->where(function ($q) {
                        $q->whereNull('provider_reply')->orWhereRaw("TRIM(provider_reply) = ''");
                    })
                    ->with(['service:id,name,type', 'user:id,email', 'user.touristProfile:id,user_id,name'])
                    ->latest('created_at')
                    ->limit(5)
                    ->get()
                    ->map(fn (Review $r) => [
                        'id' => $r->id,
                        'service_id' => $r->service_id,
                        'service_name' => $r->service?->name ?? 'Dịch vụ',
                        'reviewer_name' => $r->user?->touristProfile?->name
                            ?? ($r->user?->email ? explode('@', $r->user->email)[0] : 'Du khách'),
                        'rating' => $r->rating !== null ? (int) $r->rating : null,
                        'ai_overall_score' => $r->ai_overall_score !== null ? round((float) $r->ai_overall_score, 2) : null,
                        'content' => $r->content,
                        'created_at' => $r->created_at?->toIso8601String(),
                    ])
                    ->values()
                    ->all();

                return [
                    'kpis' => $kpis,
                    'service_breakdown' => $serviceBreakdown,
                    'charts' => $charts,
                    'recent_bookings' => $recentBookings,
                    'recent_unreplied_reviews' => $recentUnrepliedReviews,
                ];
            }
        );

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * GET /api/v1/provider/dashboard/chart?metric=revenue|bookings|guests|reviews&period=7d|month_days|12m|5y&year=2026&month=12
     */
    public function chart(Request $request): JsonResponse
    {
        $provider = $request->user()?->providerProfile;
        if (! $provider) {
            return response()->json([
                'success' => false,
                'message' => 'Bạn chưa khởi tạo hồ sơ Nhà cung cấp dịch vụ.',
            ], 403);
        }

        $metric = (string) $request->query('metric', 'revenue');
        if (! in_array($metric, ['revenue', 'bookings', 'guests', 'reviews'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Chỉ số biểu đồ không hợp lệ.',
            ], 422);
        }

        $now = Carbon::now();
        $period = (string) $request->query('period', '12m');
        $year = (int) $request->query('year', $now->year);
        $month = min(max((int) $request->query('month', $now->month), 1), 12);
        $providerId = (int) $provider->id;

        $cacheKey = "chart:p{$providerId}:{$metric}:{$period}:{$year}:{$month}";
        $seriesData = AppCacheService::remember(
            AppCacheService::NS_PROVIDER_DASHBOARD,
            $cacheKey,
            self::CACHE_TTL_SECONDS,
            fn () => $this->buildMetricSeries($providerId, $metric, $period, $year, $month)
        );

        return response()->json([
            'success' => true,
            'data' => $seriesData,
        ]);
    }

    /**
     * @return array{0: array<string, mixed>, 1: array<string, int>}
     */
    private function aggregateKpisAndBreakdown(int $providerId, int $userId): array
    {
        $now = now()->toDateTimeString();
        $isPgsql = DB::getDriverName() === 'pgsql';

        if ($isPgsql) {
            $serviceAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_services_count,
                    COUNT(*) FILTER (WHERE status = ?) AS active_services_count,
                    COUNT(*) FILTER (WHERE status = ?) AS pending_services_count,
                    COUNT(*) FILTER (WHERE status = ?) AS rejected_services_count,
                    COUNT(*) FILTER (WHERE type = 'tour') AS tour_count,
                    COUNT(*) FILTER (WHERE type = 'hotel') AS hotel_count,
                    COUNT(*) FILTER (WHERE type = 'homestay') AS homestay_count,
                    COUNT(*) FILTER (WHERE type = 'vehicle') AS vehicle_count
                FROM services
                WHERE provider_id = ? AND deleted_at IS NULL
                SQL,
                [
                    ServiceStatus::Active->value,
                    ServiceStatus::PendingReview->value,
                    ServiceStatus::Rejected->value,
                    $providerId,
                ]
            );

            $bookingAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_bookings_count,
                    COUNT(*) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed')) AS confirmed_bookings_count,
                    COUNT(*) FILTER (WHERE status IN ('confirmed', 'checked_in')) AS actionable_bookings_count,
                    COUNT(*) FILTER (WHERE status = 'pending_payment') AS pending_bookings_count,
                    COUNT(*) FILTER (WHERE status IN ('cancelled', 'refunded')) AS cancelled_bookings_count,
                    COALESCE(SUM(total_amount) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed')), 0) AS total_revenue,
                    COALESCE(SUM(deposit_amount) FILTER (WHERE status = 'confirmed' AND deposit_amount > 0), 0) AS escrow_held_amount
                FROM bookings
                WHERE provider_id = ?
                SQL,
                [$providerId]
            );

            $reviewAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_reviews_count,
                    COUNT(*) FILTER (WHERE r.provider_reply IS NULL OR TRIM(r.provider_reply) = '') AS unreplied_reviews_count,
                    COALESCE(AVG(COALESCE(r.ai_overall_score, r.rating)), 0) AS avg_rating
                FROM reviews r
                INNER JOIN services s ON s.id = r.service_id
                WHERE s.provider_id = ? AND s.deleted_at IS NULL AND r.is_hidden = FALSE
                SQL,
                [$providerId]
            );

            $miscAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    (SELECT COUNT(*) FILTER (WHERE status = 'paid') FROM withdrawal_requests WHERE provider_id = ?) AS paid_withdrawals_count,
                    (SELECT COUNT(*) FILTER (WHERE status IN ('pending', 'disputed')) FROM withdrawal_requests WHERE provider_id = ?) AS pending_withdrawals_count,
                    (SELECT COUNT(*) FROM holiday_campaigns WHERE status = 'active' AND ends_at >= ?) AS open_campaigns_count,
                    (
                        SELECT COUNT(DISTINCT sp.holiday_campaign_id)
                        FROM service_promotions sp
                        INNER JOIN services s ON s.id = sp.service_id
                        INNER JOIN holiday_campaigns hc ON hc.id = sp.holiday_campaign_id
                        WHERE s.provider_id = ? AND s.deleted_at IS NULL
                          AND sp.is_active = TRUE
                          AND hc.status = 'active' AND hc.ends_at >= ?
                    ) AS joined_campaigns_count
                SQL,
                [$providerId, $providerId, $now, $providerId, $now]
            );
        } else {
            $serviceAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_services_count,
                    SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS active_services_count,
                    SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS pending_services_count,
                    SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS rejected_services_count,
                    SUM(CASE WHEN type = 'tour' THEN 1 ELSE 0 END) AS tour_count,
                    SUM(CASE WHEN type = 'hotel' THEN 1 ELSE 0 END) AS hotel_count,
                    SUM(CASE WHEN type = 'homestay' THEN 1 ELSE 0 END) AS homestay_count,
                    SUM(CASE WHEN type = 'vehicle' THEN 1 ELSE 0 END) AS vehicle_count
                FROM services
                WHERE provider_id = ? AND deleted_at IS NULL
                SQL,
                [
                    ServiceStatus::Active->value,
                    ServiceStatus::PendingReview->value,
                    ServiceStatus::Rejected->value,
                    $providerId,
                ]
            );

            $bookingAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_bookings_count,
                    SUM(CASE WHEN status IN ('confirmed', 'checked_in', 'completed') THEN 1 ELSE 0 END) AS confirmed_bookings_count,
                    SUM(CASE WHEN status IN ('confirmed', 'checked_in') THEN 1 ELSE 0 END) AS actionable_bookings_count,
                    SUM(CASE WHEN status = 'pending_payment' THEN 1 ELSE 0 END) AS pending_bookings_count,
                    SUM(CASE WHEN status IN ('cancelled', 'refunded') THEN 1 ELSE 0 END) AS cancelled_bookings_count,
                    COALESCE(SUM(CASE WHEN status IN ('confirmed', 'checked_in', 'completed') THEN total_amount ELSE 0 END), 0) AS total_revenue,
                    COALESCE(SUM(CASE WHEN status = 'confirmed' AND deposit_amount > 0 THEN deposit_amount ELSE 0 END), 0) AS escrow_held_amount
                FROM bookings
                WHERE provider_id = ?
                SQL,
                [$providerId]
            );

            $reviewAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_reviews_count,
                    SUM(CASE WHEN r.provider_reply IS NULL OR TRIM(r.provider_reply) = '' THEN 1 ELSE 0 END) AS unreplied_reviews_count,
                    COALESCE(AVG(COALESCE(r.ai_overall_score, r.rating)), 0) AS avg_rating
                FROM reviews r
                INNER JOIN services s ON s.id = r.service_id
                WHERE s.provider_id = ? AND s.deleted_at IS NULL AND r.is_hidden = 0
                SQL,
                [$providerId]
            );

            $miscAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    (SELECT SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) FROM withdrawal_requests WHERE provider_id = ?) AS paid_withdrawals_count,
                    (SELECT SUM(CASE WHEN status IN ('pending', 'disputed') THEN 1 ELSE 0 END) FROM withdrawal_requests WHERE provider_id = ?) AS pending_withdrawals_count,
                    (SELECT COUNT(*) FROM holiday_campaigns WHERE status = 'active' AND ends_at >= ?) AS open_campaigns_count,
                    (
                        SELECT COUNT(DISTINCT sp.holiday_campaign_id)
                        FROM service_promotions sp
                        INNER JOIN services s ON s.id = sp.service_id
                        INNER JOIN holiday_campaigns hc ON hc.id = sp.holiday_campaign_id
                        WHERE s.provider_id = ? AND s.deleted_at IS NULL
                          AND sp.is_active = 1
                          AND hc.status = 'active' AND hc.ends_at >= ?
                    ) AS joined_campaigns_count
                SQL,
                [$providerId, $providerId, $now, $providerId, $now]
            );
        }

        $wallet = Wallet::where('user_id', $userId)->first();

        $kpis = [
            'total_revenue' => round((float) ($bookingAgg->total_revenue ?? 0), 2),
            'total_bookings_count' => (int) ($bookingAgg->total_bookings_count ?? 0),
            'confirmed_bookings_count' => (int) ($bookingAgg->confirmed_bookings_count ?? 0),
            'actionable_bookings_count' => (int) ($bookingAgg->actionable_bookings_count ?? 0),
            'pending_bookings_count' => (int) ($bookingAgg->pending_bookings_count ?? 0),
            'cancelled_bookings_count' => (int) ($bookingAgg->cancelled_bookings_count ?? 0),
            'total_services_count' => (int) ($serviceAgg->total_services_count ?? 0),
            'active_services_count' => (int) ($serviceAgg->active_services_count ?? 0),
            'pending_services_count' => (int) ($serviceAgg->pending_services_count ?? 0),
            'rejected_services_count' => (int) ($serviceAgg->rejected_services_count ?? 0),
            'wallet_available_balance' => round((float) ($wallet?->balance ?? 0), 2),
            'wallet_locked_balance' => round((float) ($wallet?->locked_balance ?? 0), 2),
            'escrow_held_amount' => round((float) ($bookingAgg->escrow_held_amount ?? 0), 2),
            'paid_withdrawals_count' => (int) ($miscAgg->paid_withdrawals_count ?? 0),
            'pending_withdrawals_count' => (int) ($miscAgg->pending_withdrawals_count ?? 0),
            'average_rating' => round((float) ($reviewAgg->avg_rating ?? 0), 2),
            'total_reviews_count' => (int) ($reviewAgg->total_reviews_count ?? 0),
            'unreplied_reviews_count' => (int) ($reviewAgg->unreplied_reviews_count ?? 0),
            'joined_campaigns_count' => (int) ($miscAgg->joined_campaigns_count ?? 0),
            'open_campaigns_count' => (int) ($miscAgg->open_campaigns_count ?? 0),
        ];

        $serviceBreakdown = [
            'tour' => (int) ($serviceAgg->tour_count ?? 0),
            'hotel' => (int) ($serviceAgg->hotel_count ?? 0),
            'homestay' => (int) ($serviceAgg->homestay_count ?? 0),
            'vehicle' => (int) ($serviceAgg->vehicle_count ?? 0),
        ];

        return [$kpis, $serviceBreakdown];
    }

    /**
     * @return array<string, mixed>
     */
    private function buildMetricSeries(int $providerId, string $metric, string $period, int $year, int $month): array
    {
        $buckets = [];
        $prevStart = null;
        $prevEnd = null;
        $truncUnit = 'month';
        $keyFormat = 'Y-m';

        if ($period === '7d') {
            $truncUnit = 'day';
            $keyFormat = 'Y-m-d';
            $start = Carbon::today()->subDays(6)->startOfDay();
            $prevEnd = $start->copy()->subSecond();
            $prevStart = $start->copy()->subDays(7);

            for ($i = 0; $i < 7; $i++) {
                $d = $start->copy()->addDays($i);
                $buckets[] = [
                    'key' => $d->format($keyFormat),
                    'label' => $d->format('d/m'),
                    'full_label' => 'Ngày '.$d->format('d/m/Y'),
                    'start' => $d->copy()->startOfDay(),
                    'end' => $d->copy()->endOfDay(),
                ];
            }
        } elseif ($period === 'month_days') {
            $truncUnit = 'day';
            $keyFormat = 'Y-m-d';
            $firstDay = Carbon::create($year, $month, 1)->startOfDay();
            $daysInMonth = $firstDay->daysInMonth;
            $prevMonth = $firstDay->copy()->subMonth();
            $prevStart = $prevMonth->copy()->startOfMonth();
            $prevEnd = $prevMonth->copy()->endOfMonth();

            for ($day = 1; $day <= $daysInMonth; $day++) {
                $d = Carbon::create($year, $month, $day);
                $buckets[] = [
                    'key' => $d->format($keyFormat),
                    'label' => $d->format('d'),
                    'full_label' => 'Ngày '.$d->format('d/m/Y'),
                    'start' => $d->copy()->startOfDay(),
                    'end' => $d->copy()->endOfDay(),
                ];
            }
        } elseif ($period === '5y') {
            $truncUnit = 'year';
            $keyFormat = 'Y';
            $startYear = $year - 4;
            $prevStart = Carbon::create($startYear - 5, 1, 1)->startOfYear();
            $prevEnd = Carbon::create($startYear - 1, 12, 31)->endOfYear();

            for ($y = $startYear; $y <= $year; $y++) {
                $d = Carbon::create($y, 1, 1);
                $buckets[] = [
                    'key' => $d->format($keyFormat),
                    'label' => (string) $y,
                    'full_label' => 'Năm '.$y,
                    'start' => $d->copy()->startOfYear(),
                    'end' => $d->copy()->endOfYear(),
                ];
            }
        } else {
            $period = '12m';
            $truncUnit = 'month';
            $keyFormat = 'Y-m';
            $prevStart = Carbon::create($year - 1, 1, 1)->startOfYear();
            $prevEnd = Carbon::create($year - 1, 12, 31)->endOfYear();

            for ($m = 1; $m <= 12; $m++) {
                $d = Carbon::create($year, $m, 1);
                $buckets[] = [
                    'key' => $d->format($keyFormat),
                    'label' => 'T'.$m,
                    'full_label' => 'Tháng '.$m.'/'.$year,
                    'start' => $d->copy()->startOfMonth(),
                    'end' => $d->copy()->endOfMonth(),
                ];
            }
        }

        $rangeStart = $buckets[0]['start'];
        $rangeEnd = $buckets[count($buckets) - 1]['end'];

        [$bucketTotals, $previousTotal] = $this->aggregateSeriesAndPreviousTotal(
            $providerId,
            $metric,
            $truncUnit,
            $rangeStart,
            $rangeEnd,
            $prevStart,
            $prevEnd
        );

        $series = [];
        $currentTotal = 0.0;

        foreach ($buckets as $bucket) {
            $val = (float) ($bucketTotals[$bucket['key']] ?? 0.0);
            $currentTotal += $val;

            $series[] = [
                'label' => $bucket['label'],
                'full_label' => $bucket['full_label'],
                'value' => $val,
            ];
        }

        if ($previousTotal > 0) {
            $growthPercent = round((($currentTotal - $previousTotal) / $previousTotal) * 100, 1);
        } elseif ($currentTotal > 0) {
            $growthPercent = 100.0;
        } else {
            $growthPercent = 0.0;
        }

        return [
            'metric' => $metric,
            'period' => $period,
            'year' => $year,
            'month' => $month,
            'total' => $currentTotal,
            'previous_total' => $previousTotal,
            'growth_percent' => $growthPercent,
            'series' => $series,
        ];
    }

    /**
     * @return array{0: array<string, float>, 1: float}
     */
    private function aggregateSeriesAndPreviousTotal(
        int $providerId,
        string $metric,
        string $truncUnit,
        Carbon $rangeStart,
        Carbon $rangeEnd,
        Carbon $prevStart,
        Carbon $prevEnd
    ): array {
        $isPgsql = DB::getDriverName() === 'pgsql';

        if ($metric === 'reviews') {
            $dateCol = 'reviews.created_at';
            $valueExpr = 'COUNT(*)';
            $query = DB::table('reviews')
                ->join('services', 'services.id', '=', 'reviews.service_id')
                ->where('services.provider_id', $providerId)
                ->whereNull('services.deleted_at')
                ->where('reviews.is_hidden', false);
        } else {
            $dateCol = 'bookings.created_at';
            $valueExpr = match ($metric) {
                'revenue' => 'COALESCE(SUM(bookings.total_amount), 0)',
                'guests' => 'COALESCE(SUM(bookings.quantity), 0)',
                default => 'COUNT(*)',
            };
            $query = DB::table('bookings')->where('bookings.provider_id', $providerId);

            if (in_array($metric, ['revenue', 'guests'], true)) {
                $query->whereIn('bookings.status', ['confirmed', 'checked_in', 'completed']);
            }
        }

        if ($isPgsql) {
            $pgFormat = match ($truncUnit) {
                'day' => 'YYYY-MM-DD',
                'year' => 'YYYY',
                default => 'YYYY-MM',
            };

            $query->selectRaw(
                "CASE WHEN {$dateCol} >= ? AND {$dateCol} <= ? THEN TO_CHAR(DATE_TRUNC(?, {$dateCol}), '{$pgFormat}') ELSE '__PREV__' END AS bucket_key, {$valueExpr} AS agg_value",
                [$rangeStart->toDateTimeString(), $rangeEnd->toDateTimeString(), $truncUnit]
            );
        } else {
            $sqliteFormat = match ($truncUnit) {
                'day' => '%Y-%m-%d',
                'year' => '%Y',
                default => '%Y-%m',
            };

            $query->selectRaw(
                "CASE WHEN {$dateCol} >= ? AND {$dateCol} <= ? THEN strftime('{$sqliteFormat}', {$dateCol}) ELSE '__PREV__' END AS bucket_key, {$valueExpr} AS agg_value",
                [$rangeStart->toDateTimeString(), $rangeEnd->toDateTimeString()]
            );
        }

        $query->where(function ($q) use ($dateCol, $rangeStart, $rangeEnd, $prevStart, $prevEnd) {
            $q->whereBetween($dateCol, [$rangeStart, $rangeEnd])
                ->orWhereBetween($dateCol, [$prevStart, $prevEnd]);
        })->groupBy('bucket_key');

        $rows = $query->get();
        $bucketTotals = [];
        $previousTotal = 0.0;

        foreach ($rows as $row) {
            if ($row->bucket_key === '__PREV__') {
                $previousTotal = (float) $row->agg_value;
            } elseif ($row->bucket_key !== null) {
                $bucketTotals[(string) $row->bucket_key] = (float) $row->agg_value;
            }
        }

        return [$bucketTotals, $previousTotal];
    }
}

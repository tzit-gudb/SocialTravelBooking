<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Services\AppCacheService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminDashboardController extends Controller
{
    private const CACHE_TTL_SECONDS = 60;

    /**
     * GET /api/v1/admin/dashboard
     * Tổng hợp KPI vận hành thực tế, cơ cấu sàn, 4 biểu đồ mặc định và danh sách tác vụ gần đây.
     * Tối ưu bằng PostgreSQL Conditional Aggregation (FILTER) + DATE_TRUNC + Cache.
     */
    public function overview(Request $request): JsonResponse
    {
        $now = Carbon::now();
        $year = (int) $request->query('year', $now->year);
        $month = min(max((int) $request->query('month', $now->month), 1), 12);
        $period = (string) $request->query('period', '12m');

        $cacheKey = "overview:{$period}:{$year}:{$month}";

        $data = AppCacheService::remember(
            AppCacheService::NS_ADMIN_DASHBOARD,
            $cacheKey,
            self::CACHE_TTL_SECONDS,
            function () use ($period, $year, $month) {
                [$kpis, $serviceBreakdown] = $this->aggregateKpisAndBreakdown();

                $charts = [
                    'gmv' => $this->buildMetricSeries('gmv', $period, $year, $month),
                    'bookings' => $this->buildMetricSeries('bookings', $period, $year, $month),
                    'users' => $this->buildMetricSeries('users', $period, $year, $month),
                    'posts' => $this->buildMetricSeries('posts', $period, $year, $month),
                ];

                $recentPendingProviders = ProviderProfile::query()
                    ->where('status', ProviderStatus::Pending->value)
                    ->with('businessType:id,name')
                    ->latest('created_at')
                    ->limit(5)
                    ->get()
                    ->map(fn (ProviderProfile $p) => [
                        'id' => $p->id,
                        'business_name' => $p->business_name,
                        'representative_name' => $p->representative_name,
                        'business_type' => $p->businessType?->name,
                        'created_at' => $p->created_at,
                    ])
                    ->values()
                    ->all();

                $recentPendingServices = Service::query()
                    ->where('status', ServiceStatus::PendingReview->value)
                    ->with('provider:id,business_name')
                    ->latest('created_at')
                    ->limit(5)
                    ->get()
                    ->map(fn (Service $s) => [
                        'id' => $s->id,
                        'name' => $s->name,
                        'type' => $s->type,
                        'base_price' => (float) $s->base_price,
                        'price_unit' => $s->price_unit,
                        'provider_name' => $s->provider?->business_name ?? 'Đối tác',
                        'created_at' => $s->created_at,
                    ])
                    ->values()
                    ->all();

                $recentBookings = Booking::query()
                    ->with(['service:id,name', 'provider:id,business_name'])
                    ->latest('created_at')
                    ->limit(5)
                    ->get()
                    ->map(fn (Booking $b) => [
                        'id' => $b->id,
                        'booking_code' => $b->booking_code,
                        'contact_name' => $b->contact_name,
                        'service_name' => $b->service?->name ?? 'Dịch vụ',
                        'provider_name' => $b->provider?->business_name ?? 'Đối tác',
                        'total_amount' => (float) $b->total_amount,
                        'status' => $b->status,
                        'created_at' => $b->created_at,
                    ])
                    ->values()
                    ->all();

                return [
                    'kpis' => $kpis,
                    'service_breakdown' => $serviceBreakdown,
                    'charts' => $charts,
                    'recent_pending_providers' => $recentPendingProviders,
                    'recent_pending_services' => $recentPendingServices,
                    'recent_bookings' => $recentBookings,
                ];
            }
        );

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * GET /api/v1/admin/dashboard/chart?metric=gmv|bookings|users|posts&period=7d|month_days|12m|5y&year=2026&month=11
     * Trả dữ liệu chuỗi thời gian cho từng biểu đồ độc lập khi Admin đổi bộ lọc Ngày / Tháng / Năm.
     */
    public function chart(Request $request): JsonResponse
    {
        $metric = (string) $request->query('metric', 'gmv');
        if (! in_array($metric, ['gmv', 'bookings', 'users', 'posts'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Chỉ số biểu đồ không hợp lệ.',
            ], 422);
        }

        $now = Carbon::now();
        $period = (string) $request->query('period', '12m');
        $year = (int) $request->query('year', $now->year);
        $month = min(max((int) $request->query('month', $now->month), 1), 12);

        $cacheKey = "chart:{$metric}:{$period}:{$year}:{$month}";
        $seriesData = AppCacheService::remember(
            AppCacheService::NS_ADMIN_DASHBOARD,
            $cacheKey,
            self::CACHE_TTL_SECONDS,
            fn () => $this->buildMetricSeries($metric, $period, $year, $month)
        );

        return response()->json([
            'success' => true,
            'data' => $seriesData,
        ]);
    }

    /**
     * Gom ~19 câu COUNT/SUM rời rạc thành 3 câu truy vấn Conditional Aggregation (PostgreSQL FILTER).
     *
     * @return array{0: array<string, mixed>, 1: array<string, int>}
     */
    private function aggregateKpisAndBreakdown(): array
    {
        $isPgsql = DB::getDriverName() === 'pgsql';

        if ($isPgsql) {
            $summary = DB::selectOne(
                <<<'SQL'
                SELECT
                    (SELECT COUNT(*) FILTER (WHERE role = ?) FROM users) AS tourists_count,
                    (SELECT COUNT(*) FILTER (WHERE role = ?) FROM users) AS providers_count,
                    (SELECT COUNT(*) FILTER (WHERE status = ?) FROM provider_profiles) AS pending_providers_count,
                    (SELECT COUNT(*) FILTER (WHERE status = ?) FROM provider_profiles) AS approved_providers_count,
                    (SELECT COUNT(*) FROM posts WHERE deleted_at IS NULL) AS total_posts_count,
                    (SELECT COUNT(*) FILTER (WHERE status = 'pending') FROM content_reports) AS pending_reports_count,
                    (SELECT COUNT(*) FROM coupons) AS active_coupons_count
                SQL,
                [
                    UserRole::Tourist->value,
                    UserRole::Provider->value,
                    ProviderStatus::Pending->value,
                    ProviderStatus::Approved->value,
                ]
            );

            $serviceAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) FILTER (WHERE status = ?) AS pending_services_count,
                    COUNT(*) FILTER (WHERE status = ?) AS active_services_count,
                    COUNT(*) FILTER (WHERE type = 'tour') AS tour_count,
                    COUNT(*) FILTER (WHERE type = 'hotel') AS hotel_count,
                    COUNT(*) FILTER (WHERE type = 'homestay') AS homestay_count,
                    COUNT(*) FILTER (WHERE type = 'vehicle') AS vehicle_count
                FROM services
                WHERE deleted_at IS NULL
                SQL,
                [
                    ServiceStatus::PendingReview->value,
                    ServiceStatus::Active->value,
                ]
            );

            $bookingAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_bookings_count,
                    COUNT(*) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed')) AS confirmed_bookings_count,
                    COUNT(*) FILTER (WHERE status = 'pending_payment') AS pending_bookings_count,
                    COUNT(*) FILTER (WHERE status IN ('cancelled', 'refunded')) AS cancelled_bookings_count,
                    COALESCE(SUM(total_amount) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed')), 0) AS total_gmv
                FROM bookings
                SQL
            );
        } else {
            $summary = DB::selectOne(
                <<<'SQL'
                SELECT
                    (SELECT SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) FROM users) AS tourists_count,
                    (SELECT SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) FROM users) AS providers_count,
                    (SELECT SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) FROM provider_profiles) AS pending_providers_count,
                    (SELECT SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) FROM provider_profiles) AS approved_providers_count,
                    (SELECT COUNT(*) FROM posts WHERE deleted_at IS NULL) AS total_posts_count,
                    (SELECT SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) FROM content_reports) AS pending_reports_count,
                    (SELECT COUNT(*) FROM coupons) AS active_coupons_count
                SQL,
                [
                    UserRole::Tourist->value,
                    UserRole::Provider->value,
                    ProviderStatus::Pending->value,
                    ProviderStatus::Approved->value,
                ]
            );

            $serviceAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS pending_services_count,
                    SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS active_services_count,
                    SUM(CASE WHEN type = 'tour' THEN 1 ELSE 0 END) AS tour_count,
                    SUM(CASE WHEN type = 'hotel' THEN 1 ELSE 0 END) AS hotel_count,
                    SUM(CASE WHEN type = 'homestay' THEN 1 ELSE 0 END) AS homestay_count,
                    SUM(CASE WHEN type = 'vehicle' THEN 1 ELSE 0 END) AS vehicle_count
                FROM services
                WHERE deleted_at IS NULL
                SQL,
                [
                    ServiceStatus::PendingReview->value,
                    ServiceStatus::Active->value,
                ]
            );

            $bookingAgg = DB::selectOne(
                <<<'SQL'
                SELECT
                    COUNT(*) AS total_bookings_count,
                    SUM(CASE WHEN status IN ('confirmed', 'checked_in', 'completed') THEN 1 ELSE 0 END) AS confirmed_bookings_count,
                    SUM(CASE WHEN status = 'pending_payment' THEN 1 ELSE 0 END) AS pending_bookings_count,
                    SUM(CASE WHEN status IN ('cancelled', 'refunded') THEN 1 ELSE 0 END) AS cancelled_bookings_count,
                    COALESCE(SUM(CASE WHEN status IN ('confirmed', 'checked_in', 'completed') THEN total_amount ELSE 0 END), 0) AS total_gmv
                FROM bookings
                SQL
            );
        }

        $touristsCount = (int) ($summary->tourists_count ?? 0);
        $providersCount = (int) ($summary->providers_count ?? 0);

        $kpis = [
            'pending_providers_count' => (int) ($summary->pending_providers_count ?? 0),
            'approved_providers_count' => (int) ($summary->approved_providers_count ?? 0),
            'pending_services_count' => (int) ($serviceAgg->pending_services_count ?? 0),
            'active_services_count' => (int) ($serviceAgg->active_services_count ?? 0),
            'total_users_count' => $touristsCount + $providersCount,
            'tourists_count' => $touristsCount,
            'providers_count' => $providersCount,
            'total_bookings_count' => (int) ($bookingAgg->total_bookings_count ?? 0),
            'confirmed_bookings_count' => (int) ($bookingAgg->confirmed_bookings_count ?? 0),
            'pending_bookings_count' => (int) ($bookingAgg->pending_bookings_count ?? 0),
            'cancelled_bookings_count' => (int) ($bookingAgg->cancelled_bookings_count ?? 0),
            'total_gmv' => (float) ($bookingAgg->total_gmv ?? 0),
            'total_posts_count' => (int) ($summary->total_posts_count ?? 0),
            'pending_reports_count' => (int) ($summary->pending_reports_count ?? 0),
            'active_coupons_count' => (int) ($summary->active_coupons_count ?? 0),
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
     * Xây dựng dữ liệu chuỗi thời gian bằng PostgreSQL DATE_TRUNC + GROUP BY
     * (không kéo bản ghi thô vào PHP RAM).
     *
     * @return array<string, mixed>
     */
    private function buildMetricSeries(string $metric, string $period, int $year, int $month): array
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
            $metric,
            $truncUnit,
            $keyFormat,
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
     * Gom đồng thời cả dữ liệu từng bucket kỳ hiện tại và tổng kỳ trước trong 1 truy vấn SQL duy nhất.
     *
     * @return array{0: array<string, float>, 1: float}
     */
    private function aggregateSeriesAndPreviousTotal(
        string $metric,
        string $truncUnit,
        string $keyFormat,
        Carbon $rangeStart,
        Carbon $rangeEnd,
        Carbon $prevStart,
        Carbon $prevEnd
    ): array {
        $table = match ($metric) {
            'gmv', 'bookings' => 'bookings',
            'users' => 'users',
            'posts' => 'posts',
        };

        $valueExpr = $metric === 'gmv' ? 'COALESCE(SUM(total_amount), 0)' : 'COUNT(*)';
        $isPgsql = DB::getDriverName() === 'pgsql';

        if ($isPgsql) {
            $pgFormat = match ($truncUnit) {
                'day' => 'YYYY-MM-DD',
                'year' => 'YYYY',
                default => 'YYYY-MM',
            };

            $query = DB::table($table)
                ->selectRaw(
                    "CASE WHEN created_at >= ? AND created_at <= ? THEN TO_CHAR(DATE_TRUNC(?, created_at), '{$pgFormat}') ELSE '__PREV__' END AS bucket_key, {$valueExpr} AS agg_value",
                    [$rangeStart->toDateTimeString(), $rangeEnd->toDateTimeString(), $truncUnit]
                )
                ->where(function ($q) use ($rangeStart, $rangeEnd, $prevStart, $prevEnd) {
                    $q->whereBetween('created_at', [$rangeStart, $rangeEnd])
                        ->orWhereBetween('created_at', [$prevStart, $prevEnd]);
                })
                ->groupBy('bucket_key');
        } else {
            $sqliteFormat = match ($truncUnit) {
                'day' => '%Y-%m-%d',
                'year' => '%Y',
                default => '%Y-%m',
            };

            $query = DB::table($table)
                ->selectRaw(
                    "CASE WHEN created_at >= ? AND created_at <= ? THEN strftime('{$sqliteFormat}', created_at) ELSE '__PREV__' END AS bucket_key, {$valueExpr} AS agg_value",
                    [$rangeStart->toDateTimeString(), $rangeEnd->toDateTimeString()]
                )
                ->where(function ($q) use ($rangeStart, $rangeEnd, $prevStart, $prevEnd) {
                    $q->whereBetween('created_at', [$rangeStart, $rangeEnd])
                        ->orWhereBetween('created_at', [$prevStart, $prevEnd]);
                })
                ->groupBy('bucket_key');
        }

        if ($metric === 'gmv') {
            $query->whereIn('status', ['confirmed', 'checked_in', 'completed']);
        } elseif ($metric === 'users') {
            $query->whereIn('role', [UserRole::Provider->value, UserRole::Tourist->value]);
        } elseif ($metric === 'posts') {
            $query->whereNull('deleted_at');
        }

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

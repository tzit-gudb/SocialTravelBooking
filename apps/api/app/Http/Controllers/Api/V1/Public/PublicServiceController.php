<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Http\Controllers\Controller;
use App\Models\Amenity;
use App\Models\Location;
use App\Models\Service;
use App\Models\ServiceInclusion;
use App\Models\ServicePromotion;
use App\Services\BookingService;
use App\Services\ReviewService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PublicServiceController extends Controller
{
    public function __construct(
        private readonly BookingService $bookingService,
        private readonly ReviewService $reviewService
    ) {}

    private function resolveActivePromotion(Service $service): ?array
    {
        $now = now();
        $activePromos = $service->promotions->filter(function (ServicePromotion $promo) use ($now) {
            $campaign = $promo->holidayCampaign;

            return $promo->is_active
                && $campaign
                && $campaign->status === 'active'
                && $campaign->starts_at <= $now
                && $campaign->ends_at >= $now;
        });

        if ($activePromos->isEmpty()) {
            return null;
        }

        $best = $activePromos->sortByDesc(function (ServicePromotion $promo) {
            $campaign = $promo->holidayCampaign;
            $boost = max(0, (float) $promo->discount_value - (float) $campaign->discount_value);

            return ((int) $campaign->priority * 10000) + ($boost > 0 ? 5000 + ($boost * 10) : 0);
        })->first();

        $campaign = $best->holidayCampaign;
        $basePrice = (float) $service->base_price;

        if ($best->discount_type === 'fixed') {
            $discountAmount = min($basePrice, (float) $best->discount_value);
        } else {
            $discountAmount = $basePrice * ((float) $best->discount_value / 100);
            if ($campaign->max_discount !== null && $campaign->max_discount > 0) {
                $discountAmount = min($discountAmount, (float) $campaign->max_discount);
            }
        }

        $discountedPrice = max(0, round($basePrice - $discountAmount));
        $boost = max(0, (float) $best->discount_value - (float) $campaign->discount_value);

        return [
            'id' => $best->id,
            'campaign_id' => $campaign->id,
            'campaign_name' => $campaign->name,
            'badge_text' => $campaign->badge_text ?: ('-'.rtrim(rtrim(number_format($best->discount_value, 2, '.', ''), '0'), '.').($best->discount_type === 'fixed' ? '₫' : '%')),
            'discount_type' => $best->discount_type,
            'discount_value' => (float) $best->discount_value,
            'campaign_default_discount' => (float) $campaign->discount_value,
            'discount_boost' => $boost,
            'priority' => (int) $campaign->priority,
            'discounted_price' => $discountedPrice,
            'ends_at' => $campaign->ends_at?->toIso8601String(),
        ];
    }

    /**
     * GET /api/v1/public/services
     * Tìm kiếm & khám phá các dịch vụ du lịch đang mở bán (status = active, provider approved).
     */
    public function index(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('q', ''));
        $locationId = $request->query('location_id');
        $locationSlug = trim((string) $request->query('location_slug', ''));
        $categoryId = $request->query('category_id');
        $type = trim((string) $request->query('type', ''));
        $group = trim((string) $request->query('group', ''));
        $minPrice = $request->query('min_price');
        $maxPrice = $request->query('max_price');
        $hasPets = filter_var($request->query('has_pets', false), FILTER_VALIDATE_BOOLEAN);
        $amenityParam = $request->query('amenity_ids', $request->query('amenities', ''));
        $inclusionParam = $request->query('inclusion_ids', $request->query('inclusions', ''));
        $policyParam = $request->query('policy_ids', '');
        $startDateParam = trim((string) $request->query('start_date', ''));
        $endDateParam = trim((string) $request->query('end_date', ''));
        $quantityParam = max(1, (int) $request->query('quantity', 1));
        $sort = (string) $request->query('sort', 'newest');
        $perPage = min(max((int) $request->query('per_page', 15), 1), 50);

        $isPgsql = DB::getDriverName() === 'pgsql';

        $query = Service::query()
            ->where('services.status', ServiceStatus::Active->value)
            ->whereHas('provider', fn ($p) => $p->where('status', ProviderStatus::Approved->value))
            ->with([
                'location:id,name,slug,parent_id',
                'category:id,name,slug',
                'provider:id,business_name,address',
                'coverMedia:id,service_id,url,is_cover,sort_order',
                'policies:id,name,slug,category,rule_key,rule_config,icon',
                'promotions' => fn ($p) => $p->where('is_active', true)->with('holidayCampaign'),
            ])
            ->withCount(['reviews' => fn ($rv) => $rv->where('is_hidden', false)]);

        if ($search !== '') {
            $escaped = str_replace(['%', '_'], ['\\%', '\\_'], $search);
            if ($isPgsql) {
                $query->where(function ($sub) use ($escaped) {
                    $sub->whereRaw(
                        "immutable_unaccent(coalesce(services.name, '') || ' ' || coalesce(services.address, '') || ' ' || coalesce(services.description, '')) LIKE '%' || immutable_unaccent(?) || '%'",
                        [$escaped]
                    )->orWhereHas('location', function ($l) use ($escaped) {
                        $l->whereRaw(
                            "immutable_unaccent(coalesce(name, '')) LIKE '%' || immutable_unaccent(?) || '%'",
                            [$escaped]
                        );
                    });
                });
            } else {
                $like = '%'.$escaped.'%';
                $query->where(function ($sub) use ($like) {
                    $sub->where('services.name', 'ilike', $like)
                        ->orWhere('services.description', 'ilike', $like)
                        ->orWhere('services.address', 'ilike', $like)
                        ->orWhereHas('location', fn ($l) => $l->where('name', 'ilike', $like));
                });
            }
        }

        // Lọc theo location_id hoặc location_slug (bao gồm cả điểm đến con trực thuộc)
        $targetLocationId = null;
        if (is_numeric($locationId)) {
            $targetLocationId = (int) $locationId;
        } elseif ($locationSlug !== '') {
            $targetLocationId = Location::where('slug', $locationSlug)->value('id');
        }

        if ($targetLocationId !== null) {
            $childIds = Location::where('parent_id', $targetLocationId)->pluck('id')->all();
            $query->whereIn('services.location_id', array_merge([$targetLocationId], $childIds));
        }

        if (is_numeric($categoryId)) {
            $query->where('services.category_id', (int) $categoryId);
        }

        if ($type !== '' && $type !== 'all') {
            $types = array_filter(array_map('trim', explode(',', $type)));
            if (count($types) === 1) {
                $query->where('services.type', $types[0]);
            } elseif (count($types) > 1) {
                $query->whereIn('services.type', $types);
            }
        } elseif ($group !== '') {
            if ($group === 'accommodation') {
                $query->whereIn('services.type', ['hotel', 'homestay']);
            } elseif ($group === 'entertainment') {
                $query->where('services.type', 'tour');
            } elseif ($group === 'vehicle') {
                $query->where('services.type', 'vehicle')
                    ->whereDoesntHave('category', function ($c) {
                        $c->where('slug', 'ilike', '%tau%')
                            ->orWhere('name', 'ilike', '%vé tàu%');
                    });
            } elseif ($group === 'train') {
                $query->where(function ($sub) {
                    $sub->where('services.type', 'train')
                        ->orWhereHas('category', function ($c) {
                            $c->where('slug', 'ilike', '%tau%')
                                ->orWhere('name', 'ilike', '%vé tàu%');
                        });
                });
            }
        }

        if (is_numeric($minPrice)) {
            $query->where('services.base_price', '>=', (float) $minPrice);
        }

        if (is_numeric($maxPrice)) {
            $query->where('services.base_price', '<=', (float) $maxPrice);
        }

        if ($hasPets) {
            $query->whereHas('policies', function ($p) {
                $p->where(function ($sub) {
                    $sub->where('rule_key', 'pet_policy')
                        ->whereJsonContains('rule_config->allow_pets', true);
                })->orWhere('name', 'ilike', '%Cho phép mang theo thú cưng%');
            });
        }

        // Bộ lọc thuộc tính mở rộng (Tiện nghi, Bao gồm, Chính sách) theo logic OR: chỉ cần đáp ứng >= 1 tiêu chí
        $parseList = static function (mixed $raw): array {
            if (is_array($raw)) {
                return array_values(array_filter(array_map('trim', $raw), fn ($v) => $v !== ''));
            }
            $str = trim((string) $raw);

            return $str === '' ? [] : array_values(array_filter(array_map('trim', explode(',', $str)), fn ($v) => $v !== ''));
        };

        $rawAmenities = $parseList($amenityParam);
        $amenityNames = [];
        if (! empty($rawAmenities)) {
            $numericIds = array_values(array_filter($rawAmenities, 'is_numeric'));
            $textNames = array_values(array_filter($rawAmenities, fn ($v) => ! is_numeric($v)));
            if (! empty($numericIds)) {
                $amenityNames = array_merge($amenityNames, Amenity::whereIn('id', $numericIds)->pluck('name')->all());
            }
            $amenityNames = array_values(array_unique(array_merge($amenityNames, $textNames)));
        }

        $rawInclusions = $parseList($inclusionParam);
        $inclusionNames = [];
        if (! empty($rawInclusions)) {
            $numericIds = array_values(array_filter($rawInclusions, 'is_numeric'));
            $textNames = array_values(array_filter($rawInclusions, fn ($v) => ! is_numeric($v)));
            if (! empty($numericIds)) {
                $inclusionNames = array_merge($inclusionNames, ServiceInclusion::whereIn('id', $numericIds)->pluck('name')->all());
            }
            $inclusionNames = array_values(array_unique(array_merge($inclusionNames, $textNames)));
        }

        $policyIds = array_values(array_map('intval', array_filter($parseList($policyParam), 'is_numeric')));

        if (! empty($amenityNames) || ! empty($inclusionNames) || ! empty($policyIds)) {
            $query->where(function ($orGroup) use ($amenityNames, $inclusionNames, $policyIds, $isPgsql) {
                if ($isPgsql) {
                    foreach ($amenityNames as $amenityName) {
                        $jsonVal = json_encode([$amenityName], JSON_UNESCAPED_UNICODE);
                        $orGroup->orWhereRaw('services.amenities @> ?::jsonb', [$jsonVal])
                            ->orWhereHas('roomTypes', fn ($r) => $r->whereRaw('hotel_room_types.amenities @> ?::jsonb', [$jsonVal]));
                    }

                    foreach ($inclusionNames as $inclusionName) {
                        $jsonVal = json_encode([$inclusionName], JSON_UNESCAPED_UNICODE);
                        $orGroup->orWhereRaw('services.includes @> ?::jsonb', [$jsonVal]);
                    }
                } else {
                    foreach ($amenityNames as $amenityName) {
                        $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $amenityName).'%';
                        $orGroup->orWhereRaw('CAST(services.amenities AS TEXT) ILIKE ?', [$like])
                            ->orWhereHas('roomTypes', fn ($r) => $r->whereRaw('CAST(hotel_room_types.amenities AS TEXT) ILIKE ?', [$like]));
                    }

                    foreach ($inclusionNames as $inclusionName) {
                        $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $inclusionName).'%';
                        $orGroup->orWhereRaw('CAST(services.includes AS TEXT) ILIKE ?', [$like]);
                    }
                }

                if (! empty($policyIds)) {
                    $orGroup->orWhereHas('policies', fn ($p) => $p->whereIn('service_policies.id', $policyIds));
                }
            });
        }

        // Lọc theo khoảng ngày còn chỗ thực tế (Chỗ ở / Thuê xe) bằng 1 truy vấn PostgreSQL CTE + generate_series
        if ($startDateParam !== '') {
            try {
                $startDate = Carbon::parse($startDateParam)->startOfDay();
                $endDate = $endDateParam !== '' ? Carbon::parse($endDateParam)->startOfDay() : null;

                $unavailableIds = $isPgsql
                    ? $this->findUnavailableServiceIdsWithCte($startDate, $endDate, $quantityParam)
                    : $this->findUnavailableServiceIdsFallback($query, $startDate, $endDate, $quantityParam);

                if (! empty($unavailableIds)) {
                    $query->whereNotIn('services.id', $unavailableIds);
                }
            } catch (\Throwable) {
                // Bỏ qua nếu định dạng ngày không hợp lệ
            }
        }

        if ($sort === 'price_asc') {
            $query->orderBy('services.base_price', 'asc')->orderByDesc('services.id');
        } elseif ($sort === 'price_desc') {
            $query->orderBy('services.base_price', 'desc')->orderByDesc('services.id');
        } elseif ($sort === 'rating') {
            $query->orderByDesc('services.rating_avg')->orderByDesc('services.total_bookings')->orderByDesc('services.id');
        } else {
            $nowStr = now()->toDateTimeString();
            $promoScores = DB::table('service_promotions as sp')
                ->join('holiday_campaigns as hc', 'hc.id', '=', 'sp.holiday_campaign_id')
                ->where('sp.is_active', true)
                ->where('hc.status', 'active')
                ->where('hc.starts_at', '<=', $nowStr)
                ->where('hc.ends_at', '>=', $nowStr)
                ->groupBy('sp.service_id')
                ->selectRaw(
                    'sp.service_id, MAX((hc.priority * 10000) + CASE WHEN sp.discount_value > hc.discount_value THEN 5000 + (sp.discount_value - hc.discount_value) * 10 ELSE 0 END) AS promo_priority_score'
                );

            $query->leftJoinSub($promoScores, 'active_promo_scores', 'active_promo_scores.service_id', '=', 'services.id')
                ->select('services.*')
                ->orderByRaw('COALESCE(active_promo_scores.promo_priority_score, -1) DESC')
                ->orderByDesc('services.created_at')
                ->orderByDesc('services.id');
        }

        $paginated = $query->paginate($perPage);

        $items = collect($paginated->items())->map(function (Service $service) {
            $cover = $service->coverMedia;
            $activePromotion = $this->resolveActivePromotion($service);
            $allAmenities = is_array($service->amenities) ? $service->amenities : [];

            return [
                'id' => $service->id,
                'name' => $service->name,
                'slug' => $service->slug,
                'type' => $service->type,
                'base_price' => (float) $service->base_price,
                'price_unit' => $service->price_unit,
                'address' => $service->address,
                'description' => $service->description,
                'amenities' => array_slice($allAmenities, 0, 3),
                'amenities_count' => count($allAmenities),
                'includes' => is_array($service->includes) ? array_slice($service->includes, 0, 3) : [],
                'policies' => $service->policies->take(2)->map(fn ($p) => [
                    'id' => $p->id,
                    'name' => $p->name,
                    'category' => $p->category,
                    'icon' => $p->icon,
                ])->values(),
                'policies_count' => $service->policies->count(),
                'rating_avg' => (float) ($service->rating_avg ?? 0),
                'reviews_count' => (int) ($service->reviews_count ?? 0),
                'total_bookings' => (int) ($service->total_bookings ?? 0),
                'cover_image' => $cover?->url,
                'active_promotion' => $activePromotion,
                'location' => $service->location ? [
                    'id' => $service->location->id,
                    'name' => $service->location->name,
                    'slug' => $service->location->slug,
                ] : null,
                'category' => $service->category ? [
                    'id' => $service->category->id,
                    'name' => $service->category->name,
                ] : null,
                'provider' => $service->provider ? [
                    'id' => $service->provider->id,
                    'business_name' => $service->provider->business_name,
                ] : null,
            ];
        })->values();

        return response()->json([
            'success' => true,
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    /**
     * GET /api/v1/public/services/{id}
     * Xem chi tiết đầy đủ dịch vụ công khai.
     */
    public function show(int $id): JsonResponse
    {
        $service = Service::query()
            ->where('status', ServiceStatus::Active->value)
            ->whereHas('provider', fn ($p) => $p->where('status', ProviderStatus::Approved->value))
            ->with([
                'location:id,name,slug,parent_id',
                'location.parent:id,name,slug',
                'category:id,name,slug',
                'provider:id,business_name,phone,address',
                'media' => fn ($m) => $m->orderByDesc('is_cover')->orderBy('sort_order'),
                'schedules',
                'roomTypes' => fn ($r) => $r->where('status', 'active')->orderBy('base_price'),
                'availability' => fn ($q) => $q->where('available_date', '>=', now()->toDateString())
                    ->where('is_blocked', false)
                    ->orderBy('available_date')
                    ->limit(30),
                'reviews' => fn ($rv) => $rv->where('is_hidden', false)->with([
                    'user:id,email',
                    'user.touristProfile:id,user_id,name',
                    'user.socialProfile:id,user_id,display_name,avatar_url',
                    'service:id,type',
                    'aspectSentiments',
                ])->latest()->limit(10),
                'aspectSummaries',
                'policies:id,name,slug,category,rule_key,rule_config,icon,description',
                'promotions.holidayCampaign',
            ])
            ->withCount(['reviews' => fn ($rv) => $rv->where('is_hidden', false)])
            ->find($id);

        if (! $service) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy dịch vụ hoặc dịch vụ chưa được mở bán.',
            ], 404);
        }

        $cover = $service->media->firstWhere('is_cover', true) ?? $service->media->first();
        $activePromotion = $this->resolveActivePromotion($service);
        $transformedReviews = $service->reviews
            ->map(fn ($rev) => $this->reviewService->transformReview($rev))
            ->values();

        return response()->json([
            'success' => true,
            'data' => array_merge($service->toArray(), [
                'base_price' => (float) $service->base_price,
                'rating_avg' => (float) ($service->rating_avg ?? 0),
                'reviews_count' => (int) ($service->reviews_count ?? 0),
                'total_bookings' => (int) ($service->total_bookings ?? 0),
                'cover_image' => $cover?->url,
                'active_promotion' => $activePromotion,
                'policy_rules' => $this->bookingService->extractPolicyRules($service),
                'reviews' => $transformedReviews,
                'ai_review_summary' => $this->reviewService->formatServiceAiSummary($service),
            ]),
        ]);
    }

    /**
     * GET /api/v1/public/services/{id}/reviews
     * Danh sách đánh giá công khai của 1 dịch vụ (có lọc theo sao & phân trang).
     */
    public function reviews(Request $request, int $id): JsonResponse
    {
        $exists = Service::query()
            ->where('id', $id)
            ->where('status', ServiceStatus::Active->value)
            ->exists();

        if (! $exists) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy dịch vụ.',
            ], 404);
        }

        $result = $this->reviewService->listPublicServiceReviews($id, [
            'rating' => $request->query('rating'),
            'per_page' => $request->query('per_page', 15),
        ]);

        return response()->json(array_merge(['success' => true], $result));
    }

    /**
     * Tính danh sách service_id đã hết chỗ trong khoảng ngày [startDate, endDate]
     * chỉ bằng 1 truy vấn PostgreSQL CTE + generate_series (loại bỏ hoàn toàn N+1).
     *
     * @return array<int, int>
     */
    public function findUnavailableServiceIdsWithCte(Carbon $startDate, ?Carbon $endDate, int $quantity): array
    {
        $stayEnd = ($endDate && $endDate->gt($startDate))
            ? $endDate->copy()
            : $startDate->copy()->addDay();
        $stayFirstDay = $startDate->format('Y-m-d');
        $stayLastDay = $stayEnd->copy()->subDay()->format('Y-m-d');

        $vehicleFirstDay = $startDate->format('Y-m-d');
        $vehicleHasDays = ! $endDate || $endDate->gte($startDate);
        $vehicleLastDay = ($endDate && $endDate->gte($startDate))
            ? $endDate->format('Y-m-d')
            : $startDate->format('Y-m-d');

        $now = now();
        $todayStr = $now->format('Y-m-d');
        $nowTime = $now->format('H:i');

        $sql = <<<'SQL'
            WITH
            stay_days AS (
                SELECT gs::date AS day_date
                FROM generate_series(?::date, ?::date, interval '1 day') AS gs
            ),
            vehicle_days AS (
                SELECT gs::date AS day_date
                FROM generate_series(?::date, ?::date, interval '1 day') AS gs
                WHERE ? = true
            ),
            service_checkout AS (
                SELECT spa.service_id,
                       MAX(sp.rule_config->>'checkout_time') AS checkout_time
                FROM service_policy_assignments spa
                INNER JOIN service_policies sp ON sp.id = spa.service_policy_id
                WHERE sp.rule_key = 'checkin_checkout'
                GROUP BY spa.service_id
            ),
            stay_room_daily AS (
                SELECT b.service_id,
                       b.room_type_id,
                       sd.day_date,
                       SUM(GREATEST(1, COALESCE(b.quantity, 1))) AS day_booked
                FROM bookings b
                INNER JOIN stay_days sd
                    ON b.start_date <= sd.day_date
                    AND (b.end_date IS NULL OR b.end_date > sd.day_date)
                LEFT JOIN service_checkout sc ON sc.service_id = b.service_id
                WHERE b.room_type_id IS NOT NULL
                  AND b.status IN ('pending_payment', 'confirmed', 'checked_in')
                  AND b.start_date <= ?::date
                  AND (b.end_date IS NULL OR b.end_date > ?::date)
                  AND NOT (
                      sc.checkout_time ~ '^[0-9]{2}:[0-9]{2}$'
                      AND ? >= sc.checkout_time
                      AND b.end_date = ?::date
                      AND sd.day_date = ?::date
                  )
                GROUP BY b.service_id, b.room_type_id, sd.day_date
            ),
            stay_room_peaks AS (
                SELECT service_id, room_type_id, MAX(day_booked) AS peak_booked
                FROM stay_room_daily
                GROUP BY service_id, room_type_id
            ),
            stay_whole_daily AS (
                SELECT b.service_id,
                       sd.day_date,
                       SUM(GREATEST(1, COALESCE(b.quantity, 1))) AS day_booked
                FROM bookings b
                INNER JOIN stay_days sd
                    ON b.start_date <= sd.day_date
                    AND (b.end_date IS NULL OR b.end_date > sd.day_date)
                LEFT JOIN service_checkout sc ON sc.service_id = b.service_id
                WHERE b.status IN ('pending_payment', 'confirmed', 'checked_in')
                  AND b.start_date <= ?::date
                  AND (b.end_date IS NULL OR b.end_date > ?::date)
                  AND NOT (
                      sc.checkout_time ~ '^[0-9]{2}:[0-9]{2}$'
                      AND ? >= sc.checkout_time
                      AND b.end_date = ?::date
                      AND sd.day_date = ?::date
                  )
                GROUP BY b.service_id, sd.day_date
            ),
            stay_whole_peaks AS (
                SELECT service_id, MAX(day_booked) AS peak_booked
                FROM stay_whole_daily
                GROUP BY service_id
            ),
            vehicle_daily AS (
                SELECT b.service_id,
                       vd.day_date,
                       SUM(GREATEST(1, COALESCE(b.quantity, 1))) AS day_booked
                FROM bookings b
                INNER JOIN vehicle_days vd
                    ON b.start_date <= vd.day_date
                    AND ((b.end_date IS NULL AND b.start_date = vd.day_date) OR b.end_date >= vd.day_date)
                LEFT JOIN service_checkout sc ON sc.service_id = b.service_id
                WHERE b.status IN ('pending_payment', 'confirmed', 'checked_in')
                  AND b.start_date <= ?::date
                  AND ((b.end_date IS NULL AND b.start_date >= ?::date) OR b.end_date >= ?::date)
                  AND NOT (
                      sc.checkout_time ~ '^[0-9]{2}:[0-9]{2}$'
                      AND ? >= sc.checkout_time
                      AND b.end_date = ?::date
                      AND vd.day_date = ?::date
                  )
                GROUP BY b.service_id, vd.day_date
            ),
            vehicle_peaks AS (
                SELECT service_id, MAX(day_booked) AS peak_booked
                FROM vehicle_daily
                GROUP BY service_id
            )
            SELECT s.id
            FROM services s
            LEFT JOIN categories c ON c.id = s.category_id
            LEFT JOIN stay_whole_peaks swp ON swp.service_id = s.id
            LEFT JOIN vehicle_peaks vp ON vp.service_id = s.id
            WHERE s.deleted_at IS NULL
              AND s.status = 'active'
              AND (
                  (
                      s.type IN ('hotel', 'homestay')
                      AND (
                          (
                              EXISTS (
                                  SELECT 1
                                  FROM hotel_room_types rt
                                  WHERE rt.service_id = s.id AND rt.status = 'active'
                              )
                              AND NOT EXISTS (
                                  SELECT 1
                                  FROM hotel_room_types rt
                                  LEFT JOIN stay_room_peaks srp
                                      ON srp.service_id = rt.service_id
                                      AND srp.room_type_id = rt.id
                                  WHERE rt.service_id = s.id
                                    AND rt.status = 'active'
                                    AND (
                                        COALESCE(rt.inventory, rt.total_rooms, 0) <= 0
                                        OR (COALESCE(rt.inventory, rt.total_rooms, 0) - COALESCE(srp.peak_booked, 0)) >= ?
                                    )
                              )
                          )
                          OR (
                              NOT EXISTS (
                                  SELECT 1
                                  FROM hotel_room_types rt
                                  WHERE rt.service_id = s.id AND rt.status = 'active'
                              )
                              AND (1 - COALESCE(swp.peak_booked, 0)) < ?
                          )
                      )
                  )
                  OR (
                      s.type = 'vehicle'
                      AND COALESCE(LOWER(c.slug), '') NOT LIKE '%tau%'
                      AND (10 - COALESCE(vp.peak_booked, 0)) < ?
                  )
              )
        SQL;

        $rows = DB::select($sql, [
            $stayFirstDay,
            $stayLastDay,
            $vehicleFirstDay,
            $vehicleLastDay,
            $vehicleHasDays,
            // stay_room_daily
            $stayLastDay,
            $stayFirstDay,
            $nowTime,
            $todayStr,
            $todayStr,
            // stay_whole_daily
            $stayLastDay,
            $stayFirstDay,
            $nowTime,
            $todayStr,
            $todayStr,
            // vehicle_daily
            $vehicleLastDay,
            $vehicleFirstDay,
            $vehicleFirstDay,
            $nowTime,
            $todayStr,
            $todayStr,
            // quantity thresholds
            $quantity,
            $quantity,
            $quantity,
        ]);

        return array_map(static fn ($row) => (int) $row->id, $rows);
    }

    /**
     * Fallback cho driver không phải PostgreSQL.
     *
     * @param  Builder<Service>  $query
     * @return array<int, int>
     */
    private function findUnavailableServiceIdsFallback($query, Carbon $startDate, ?Carbon $endDate, int $quantity): array
    {
        $candidates = (clone $query)
            ->with([
                'roomTypes' => fn ($r) => $r->where('status', 'active'),
                'policies:id,rule_key,rule_config',
                'category:id,slug',
            ])
            ->get(['services.id', 'services.type', 'services.category_id']);

        $unavailableIds = [];
        foreach ($candidates as $svc) {
            $isStay = in_array($svc->type, ['hotel', 'homestay'], true);
            $isTrain = str_contains(strtolower((string) ($svc->category?->slug ?? '')), 'tau');
            $isVehicle = $svc->type === 'vehicle' && ! $isTrain;

            if (! $isStay && ! $isVehicle) {
                continue;
            }

            $svcEnd = $endDate ? $endDate->copy() : ($isStay ? $startDate->copy()->addDay() : $startDate->copy());
            if ($isStay && $svcEnd->lessThanOrEqualTo($startDate)) {
                $svcEnd = $startDate->copy()->addDay();
            }

            $dates = [];
            if ($isStay) {
                for ($d = $startDate->copy(); $d->lt($svcEnd); $d->addDay()) {
                    $dates[] = $d->format('Y-m-d');
                }
            } else {
                for ($d = $startDate->copy(); $d->lte($svcEnd); $d->addDay()) {
                    $dates[] = $d->format('Y-m-d');
                }
            }

            $rules = $this->bookingService->extractPolicyRules($svc);
            $checkoutTime = $rules['checkout_time'] ?? null;

            if ($isStay && $svc->roomTypes->isNotEmpty()) {
                $hasAnyRoom = false;
                foreach ($svc->roomTypes as $rt) {
                    $inv = (int) ($rt->inventory ?? $rt->total_rooms ?? 0);
                    if ($inv <= 0) {
                        $hasAnyRoom = true;
                        break;
                    }
                    $peak = $this->bookingService->calculatePeakBookedInRange($svc->id, $rt->id, $dates, true, $checkoutTime);
                    if (($inv - $peak) >= $quantity) {
                        $hasAnyRoom = true;
                        break;
                    }
                }
                if (! $hasAnyRoom) {
                    $unavailableIds[] = $svc->id;
                }
            } elseif ($isStay) {
                $peak = $this->bookingService->calculatePeakBookedInRange($svc->id, null, $dates, true, $checkoutTime);
                if ((1 - $peak) < $quantity) {
                    $unavailableIds[] = $svc->id;
                }
            } elseif ($isVehicle) {
                $peak = $this->bookingService->calculatePeakBookedInRange($svc->id, null, $dates, false, $checkoutTime);
                if ((10 - $peak) < $quantity) {
                    $unavailableIds[] = $svc->id;
                }
            }
        }

        return $unavailableIds;
    }
}

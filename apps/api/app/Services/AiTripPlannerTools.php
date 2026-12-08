<?php

namespace App\Services;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Http\Controllers\Api\V1\Public\PublicServiceController;
use App\Models\Location;
use App\Models\Service;
use App\Models\ServicePromotion;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AiTripPlannerTools
{
    private const MAX_SERVICES_PER_CALL = 8;

    /**
     * Gemini Function Calling tool declarations.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getFunctionDeclarations(): array
    {
        return [
            [
                'name' => 'get_locations',
                'description' => 'Lấy danh sách các địa điểm du lịch hiện có dịch vụ đang mở bán trên hệ thống.',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => (object) [],
                ],
            ],
            [
                'name' => 'search_services',
                'description' => 'Tìm kiếm dịch vụ du lịch thật đang mở bán (hotel, homestay, tour, vehicle) theo địa điểm, loại hình, mức giá tối đa, chính sách thú cưng và ngày dự kiến. Luôn gọi hàm này trước khi đề xuất dịch vụ.',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'location' => [
                            'type' => 'STRING',
                            'description' => 'Tên thành phố hoặc điểm đến (VD: Đà Lạt, Đà Nẵng, Hội An, Phú Quốc).',
                        ],
                        'type' => [
                            'type' => 'STRING',
                            'description' => 'Loại dịch vụ: hotel, homestay, tour hoặc vehicle.',
                            'enum' => ['hotel', 'homestay', 'tour', 'vehicle'],
                        ],
                        'max_price' => [
                            'type' => 'NUMBER',
                            'description' => 'Giá tối đa mỗi đơn vị (VND).',
                        ],
                        'allow_pets' => [
                            'type' => 'BOOLEAN',
                            'description' => 'Đặt true nếu khách có mang theo thú cưng.',
                        ],
                        'start_date' => [
                            'type' => 'STRING',
                            'description' => 'Ngày bắt đầu dự kiến (YYYY-MM-DD).',
                        ],
                        'end_date' => [
                            'type' => 'STRING',
                            'description' => 'Ngày kết thúc dự kiến (YYYY-MM-DD).',
                        ],
                        'query' => [
                            'type' => 'STRING',
                            'description' => 'Từ khóa bổ sung (VD: gần biển, săn mây, xe máy, villa).',
                        ],
                        'limit' => [
                            'type' => 'INTEGER',
                            'description' => 'Số lượng kết quả tối đa (mặc định 6, tối đa 8).',
                        ],
                    ],
                ],
            ],
            [
                'name' => 'get_active_promotions',
                'description' => 'Lấy danh sách các dịch vụ đang có chương trình khuyến mãi lễ/giảm giá hiệu lực.',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'location' => [
                            'type' => 'STRING',
                            'description' => 'Tùy chọn lọc theo tên địa điểm.',
                        ],
                    ],
                ],
            ],
            [
                'name' => 'get_service_detail',
                'description' => 'Lấy thông tin chi tiết rút gọn (hạng phòng, chính sách hủy/check-in, tiện nghi nổi bật) của 1 dịch vụ cụ thể theo service_id.',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'service_id' => [
                            'type' => 'INTEGER',
                            'description' => 'ID thật của dịch vụ lấy từ search_services.',
                        ],
                    ],
                    'required' => ['service_id'],
                ],
            ],
        ];
    }

    /**
     * Dispatch a Gemini tool call to real PostgreSQL queries with ultra-compact output.
     *
     * @param  array<string, mixed>  $args
     * @return array<string, mixed>
     */
    public function execute(string $name, array $args): array
    {
        return match ($name) {
            'get_locations' => $this->getLocations(),
            'search_services' => $this->searchServices($args),
            'get_active_promotions' => $this->getActivePromotions($args),
            'get_service_detail' => $this->getServiceDetail((int) ($args['service_id'] ?? 0)),
            default => ['error' => "Tool không được hỗ trợ: {$name}"],
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function getLocations(): array
    {
        $items = AppCacheService::remember(
            AppCacheService::NS_CATALOG_LOCATIONS,
            'ai_compact_locations',
            1800,
            fn () => Location::query()
                ->withCount([
                    'services as active_services_count' => fn ($q) => $q->where('status', ServiceStatus::Active->value),
                ])
                ->orderByDesc('active_services_count')
                ->orderBy('name')
                ->limit(30)
                ->get(['id', 'name'])
                ->map(fn (Location $loc) => [
                    'id' => (int) $loc->id,
                    'name' => $loc->name,
                    'services' => (int) $loc->active_services_count,
                ])
                ->values()
                ->all()
        );

        return ['items' => $items];
    }

    /**
     * @param  array<string, mixed>  $args
     * @return array<string, mixed>
     */
    private function searchServices(array $args): array
    {
        $location = trim((string) ($args['location'] ?? ''));
        $type = trim((string) ($args['type'] ?? ''));
        $queryText = trim((string) ($args['query'] ?? ''));
        $maxPrice = isset($args['max_price']) && is_numeric($args['max_price']) ? (float) $args['max_price'] : null;
        $allowPets = filter_var($args['allow_pets'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $startDate = trim((string) ($args['start_date'] ?? ''));
        $endDate = trim((string) ($args['end_date'] ?? ''));
        $limit = min(self::MAX_SERVICES_PER_CALL, max(1, (int) ($args['limit'] ?? 6)));

        $query = Service::query()
            ->where('status', ServiceStatus::Active->value)
            ->whereHas('provider', fn ($p) => $p->where('status', ProviderStatus::Approved->value))
            ->with([
                'location:id,name',
                'policies:id,rule_key,rule_config',
                'promotions' => fn ($p) => $p->where('is_active', true)->with('holidayCampaign:id,status,starts_at,ends_at,discount_type,discount_value,max_discount'),
            ]);

        if (in_array($type, ['hotel', 'homestay', 'tour', 'vehicle'], true)) {
            $query->where('type', $type);
        }

        $isPgsql = DB::getDriverName() === 'pgsql';

        if ($location !== '') {
            $like = '%'.$this->escapeLike($location).'%';
            $query->where(function ($sub) use ($like, $isPgsql) {
                if ($isPgsql) {
                    $sub->whereHas('location', fn ($l) => $l->whereRaw('immutable_unaccent(name) LIKE immutable_unaccent(?)', [$like]))
                        ->orWhereRaw('immutable_unaccent(address) LIKE immutable_unaccent(?)', [$like])
                        ->orWhereRaw('immutable_unaccent(name) LIKE immutable_unaccent(?)', [$like]);
                } else {
                    $sub->whereHas('location', fn ($l) => $l->where('name', 'like', $like))
                        ->orWhere('address', 'like', $like)
                        ->orWhere('name', 'like', $like);
                }
            });
        }

        if ($queryText !== '') {
            $like = '%'.$this->escapeLike($queryText).'%';
            $query->where(function ($sub) use ($like, $isPgsql) {
                if ($isPgsql) {
                    $sub->whereRaw('immutable_unaccent(name) LIKE immutable_unaccent(?)', [$like])
                        ->orWhereRaw('immutable_unaccent(COALESCE(description, \'\')) LIKE immutable_unaccent(?)', [$like]);
                } else {
                    $sub->where('name', 'like', $like)
                        ->orWhere('description', 'like', $like);
                }
            });
        }

        if ($maxPrice !== null && $maxPrice > 0) {
            $query->where('base_price', '<=', $maxPrice);
        }

        if ($allowPets) {
            $query->whereHas('policies', function ($p) {
                $p->where('rule_key', 'pet_policy')
                    ->where('rule_config->allow_pets', true);
            });
        }

        if ($startDate !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $startDate)) {
            $endFilter = ($endDate !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $endDate)) ? $endDate : $startDate;
            $query->whereDoesntHave('availability', function ($avail) use ($startDate, $endFilter) {
                $avail->whereBetween('available_date', [$startDate, $endFilter])
                    ->where(function ($blocked) {
                        $blocked->where('is_blocked', true)
                            ->orWhereColumn('booked_slots', '>=', 'total_slots');
                    });
            });

            // Đồng bộ kiểm tra tồn kho động (phòng khách sạn, homestay, thuê xe) bằng PostgreSQL CTE
            if ($isPgsql) {
                try {
                    $parsedStart = Carbon::parse($startDate)->startOfDay();
                    $parsedEnd = ($endDate !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $endDate))
                        ? Carbon::parse($endDate)->startOfDay()
                        : null;
                    $unavailableIds = app(PublicServiceController::class)
                        ->findUnavailableServiceIdsWithCte($parsedStart, $parsedEnd, 1);

                    if (! empty($unavailableIds)) {
                        $query->whereNotIn('services.id', $unavailableIds);
                    }
                } catch (\Throwable) {
                    // Bỏ qua nếu ngày truyền từ model không hợp lệ
                }
            }
        }

        $services = $query
            ->orderByDesc('rating_avg')
            ->orderByDesc('total_bookings')
            ->limit($limit)
            ->get([
                'id',
                'name',
                'type',
                'location_id',
                'base_price',
                'rating_avg',
                'total_bookings',
                'amenities',
            ]);

        $items = $services->map(fn (Service $svc) => $this->toCompactService($svc))->values()->all();

        return [
            'count' => count($items),
            'items' => $items,
        ];
    }

    /**
     * @param  array<string, mixed>  $args
     * @return array<string, mixed>
     */
    private function getActivePromotions(array $args): array
    {
        $location = trim((string) ($args['location'] ?? ''));
        $now = now();

        $query = ServicePromotion::query()
            ->where('is_active', true)
            ->whereHas('holidayCampaign', function ($c) use ($now) {
                $c->where('status', 'active')
                    ->where('starts_at', '<=', $now)
                    ->where('ends_at', '>=', $now);
            })
            ->whereHas('service', function ($s) use ($location) {
                $s->where('status', ServiceStatus::Active->value);
                if ($location !== '') {
                    $like = '%'.$this->escapeLike($location).'%';
                    if (DB::getDriverName() === 'pgsql') {
                        $s->whereHas('location', fn ($l) => $l->whereRaw('immutable_unaccent(name) LIKE immutable_unaccent(?)', [$like]));
                    } else {
                        $s->whereHas('location', fn ($l) => $l->where('name', 'like', $like));
                    }
                }
            })
            ->with([
                'holidayCampaign:id,name,discount_type,discount_value,ends_at',
                'service:id,name,type,location_id,base_price,rating_avg',
                'service.location:id,name',
            ])
            ->limit(5)
            ->get();

        $items = $query->map(function (ServicePromotion $promo) {
            $svc = $promo->service;
            $base = (float) ($svc?->base_price ?? 0);
            $discountVal = (float) ($promo->discount_value ?? $promo->holidayCampaign?->discount_value ?? 0);
            $discountType = (string) ($promo->discount_type ?? $promo->holidayCampaign?->discount_type ?? 'percent');
            $finalPrice = $discountType === 'percent'
                ? max(0, round($base * (1 - $discountVal / 100)))
                : max(0, round($base - $discountVal));

            return [
                'id' => (int) $svc?->id,
                'name' => $svc?->name,
                'type' => $svc?->type,
                'loc' => $svc?->location?->name,
                'campaign' => $promo->holidayCampaign?->name,
                'price' => (int) round($base),
                'promo_price' => (int) $finalPrice,
                'rating' => round((float) ($svc?->rating_avg ?? 0), 1),
            ];
        })->values()->all();

        return ['items' => $items];
    }

    /**
     * @return array<string, mixed>
     */
    private function getServiceDetail(int $serviceId): array
    {
        if ($serviceId <= 0) {
            return ['error' => 'service_id không hợp lệ'];
        }

        $service = Service::query()
            ->where('id', $serviceId)
            ->where('status', ServiceStatus::Active->value)
            ->with([
                'location:id,name',
                'provider:id,business_name',
                'roomTypes:id,service_id,name,base_price,max_guests,status',
                'policies:id,name,rule_key,rule_config',
            ])
            ->first([
                'id',
                'name',
                'type',
                'location_id',
                'provider_id',
                'address',
                'base_price',
                'rating_avg',
                'amenities',
                'description',
            ]);

        if (! $service) {
            return ['error' => 'Không tìm thấy dịch vụ đang mở bán'];
        }

        $rooms = $service->roomTypes
            ->where('status', 'active')
            ->take(4)
            ->map(fn ($r) => [
                'name' => $r->name,
                'price' => (int) round((float) $r->base_price),
                'guests' => (int) ($r->max_guests ?? 2),
            ])
            ->values()
            ->all();

        return [
            'id' => (int) $service->id,
            'name' => $service->name,
            'type' => $service->type,
            'loc' => $service->location?->name,
            'provider' => $service->provider?->business_name,
            'address' => $service->address,
            'price' => (int) round((float) $service->base_price),
            'rating' => round((float) ($service->rating_avg ?? 0), 1),
            'summary' => Str::limit(strip_tags((string) ($service->description ?? '')), 180),
            'tags' => array_slice(is_array($service->amenities) ? $service->amenities : [], 0, 6),
            'policies' => $service->policies->pluck('name')->take(5)->values()->all(),
            'rooms' => $rooms,
        ];
    }

    /**
     * Ultra-compact projection (~55 tokens/service) to minimize LLM context usage.
     *
     * @return array<string, mixed>
     */
    private function toCompactService(Service $service): array
    {
        $basePrice = (float) $service->base_price;
        $promoPrice = $this->resolveActivePromoPrice($service, $basePrice);
        $allowsPets = $service->policies->contains(
            fn ($p) => $p->rule_key === 'pet_policy' && ! empty($p->rule_config['allow_pets'])
        );

        $compact = [
            'id' => (int) $service->id,
            'name' => $service->name,
            'type' => $service->type,
            'loc' => $service->location?->name,
            'price' => (int) round($basePrice),
            'rating' => round((float) ($service->rating_avg ?? 0), 1),
        ];

        if ($promoPrice !== null && $promoPrice < $basePrice) {
            $compact['promo_price'] = (int) round($promoPrice);
        }
        if ($allowsPets) {
            $compact['pets'] = true;
        }
        if (is_array($service->amenities) && ! empty($service->amenities)) {
            $compact['tags'] = array_slice($service->amenities, 0, 4);
        }

        return $compact;
    }

    private function resolveActivePromoPrice(Service $service, float $basePrice): ?float
    {
        $now = now();
        $best = null;

        foreach ($service->promotions as $promo) {
            $campaign = $promo->holidayCampaign;
            if (! $campaign || $campaign->status !== 'active') {
                continue;
            }
            if ($campaign->starts_at && $campaign->starts_at->isFuture()) {
                continue;
            }
            if ($campaign->ends_at && $campaign->ends_at->isPast()) {
                continue;
            }

            $type = (string) ($promo->discount_type ?: $campaign->discount_type ?: 'percent');
            $value = (float) ($promo->discount_value ?? $campaign->discount_value ?? 0);
            $discount = $type === 'percent' ? ($basePrice * $value / 100) : $value;
            if ($campaign->max_discount && $discount > (float) $campaign->max_discount) {
                $discount = (float) $campaign->max_discount;
            }

            $candidate = max(0.0, $basePrice - $discount);
            if ($best === null || $candidate < $best) {
                $best = $candidate;
            }
        }

        return $best;
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }
}

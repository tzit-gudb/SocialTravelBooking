<?php

namespace App\Services;

use App\Models\Location;
use App\Models\SocialProfile;
use App\Models\TripItinerary;
use App\Models\TripItineraryItem;
use App\Models\User;
use App\Models\VietnamPoi;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class TripPlannerService
{
    public function __construct(
        private readonly AiClientService $aiClient,
        private readonly HybridRoutingService $routingService,
        private readonly SocialService $socialService,
    ) {}

    /**
     * Metadata cho Trip Planner Studio (34 tỉnh NQ 202/2025/QH15 + hubs + taxonomy + map style + attributions).
     *
     * @return array<string, mixed>
     */
    public function getMeta(): array
    {
        $catalog = $this->loadGeoCatalog();

        return [
            'provinces' => $catalog['provinces_34'] ?? [],
            'key_hubs' => $catalog['key_hubs'] ?? [],
            'destinations' => $this->buildDestinationsCatalog($catalog),
            'categories' => config('trip_planner.categories', []),
            'vibe_tags' => config('trip_planner.vibe_tags', []),
            'avoid_tags' => config('trip_planner.avoid_tags', []),
            'map_config' => [
                'style_url' => config('trip_planner.map_style_url'),
                'attributions' => config('trip_planner.map_attributions', []),
                'default_center' => ['lat' => 16.0544, 'lng' => 108.2022, 'zoom' => 5.4],
            ],
            'stats' => [
                'total_pois' => VietnamPoi::query()->count(),
                'stb_services_synced' => VietnamPoi::query()->where('source', 'stb_service')->count(),
            ],
        ];
    }

    /**
     * Tổng hợp toàn bộ địa điểm du lịch (34 tỉnh/thành + các điểm du lịch con trong bảng locations)
     * kèm ghi chú thuộc tỉnh/thành nào và tọa độ tâm để phục vụ Autocomplete & Lọc bản đồ.
     *
     * @param  array<string, mixed>  $catalog
     * @return array<int, array<string, mixed>>
     */
    private function buildDestinationsCatalog(array $catalog): array
    {
        $provAliases = [];
        foreach (($catalog['provinces_34'] ?? []) as $p) {
            if (! empty($p['slug'])) {
                $provAliases[(string) $p['slug']] = $p['aliases'] ?? [];
            }
        }

        // Lấy tọa độ trung bình thực tế từ bảng vietnam_pois cho từng tỉnh & hub
        $provCoords = DB::table('vietnam_pois')
            ->select('province_slug', DB::raw('AVG(lat) as lat'), DB::raw('AVG(lng) as lng'))
            ->groupBy('province_slug')
            ->get()
            ->keyBy('province_slug');

        $hubCoords = DB::table('vietnam_pois')
            ->select('sub_location_slug', DB::raw('AVG(lat) as lat'), DB::raw('AVG(lng) as lng'))
            ->whereNotNull('sub_location_slug')
            ->groupBy('sub_location_slug')
            ->get()
            ->keyBy('sub_location_slug');

        $locations = Location::query()
            ->with('parent')
            ->orderByRaw('CASE WHEN parent_id IS NOT NULL THEN 0 ELSE 1 END ASC')
            ->orderByDesc('is_popular')
            ->orderBy('name')
            ->get();

        $out = [];
        $seen = [];

        foreach ($locations as $loc) {
            $isHub = $loc->parent_id !== null && $loc->parent !== null;
            $provSlug = $isHub ? (string) $loc->parent->slug : (string) $loc->slug;
            $provName = $isHub ? (string) $loc->parent->name : (string) $loc->name;
            $key = ($isHub ? 'hub:' : 'prov:').$loc->slug;
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;

            $coordRow = $isHub
                ? ($hubCoords->get($loc->slug) ?? $provCoords->get($provSlug))
                : $provCoords->get($provSlug);

            $out[] = [
                'slug' => (string) $loc->slug,
                'name' => (string) $loc->name,
                'type' => $isHub ? 'hub' : 'province',
                'province_slug' => $provSlug,
                'province_name' => $provName,
                'hub_slug' => $isHub ? (string) $loc->slug : null,
                'subtitle' => $isHub ? 'Thuộc '.$provName : 'Tỉnh / Thành phố',
                'is_popular' => (bool) $loc->is_popular,
                'lat' => $coordRow ? round((float) $coordRow->lat, 5) : null,
                'lng' => $coordRow ? round((float) $coordRow->lng, 5) : null,
                'aliases' => $isHub ? [Str::lower(Str::ascii($loc->name))] : ($provAliases[$provSlug] ?? []),
            ];
        }

        // Fallback nếu bảng locations trống trong môi trường test
        if ($out === []) {
            foreach (($catalog['provinces_34'] ?? []) as $p) {
                $out[] = [
                    'slug' => (string) $p['slug'],
                    'name' => (string) $p['name'],
                    'type' => 'province',
                    'province_slug' => (string) $p['slug'],
                    'province_name' => (string) $p['name'],
                    'hub_slug' => null,
                    'subtitle' => 'Tỉnh / Thành phố',
                    'is_popular' => false,
                    'lat' => null,
                    'lng' => null,
                    'aliases' => $p['aliases'] ?? [],
                ];
            }
        }

        return $out;
    }

    /**
     * Tìm kiếm POI trên toàn Việt Nam (theo từ khóa không dấu, tỉnh, hub, danh mục, source, bbox map viewport).
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function searchPois(array $filters): array
    {
        $query = VietnamPoi::query();
        $this->applyPoiFilters($query, $filters);

        $perPage = max(1, min(60, (int) ($filters['per_page'] ?? 20)));

        $paginator = $query
            ->orderByRaw("CASE WHEN source = 'stb_service' THEN 0 ELSE 1 END ASC")
            ->orderByDesc('popularity_score')
            ->orderBy('id')
            ->paginate($perPage);

        return [
            'items' => collect($paginator->items())->map(fn (VietnamPoi $poi) => $this->formatPoi($poi))->values()->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    /**
     * Endpoint siêu nhẹ trả toàn bộ điểm POI trong khung nhìn bản đồ (tối đa 2.000 điểm / khung nhìn)
     * để render mượt WebGL Clustering + tương tác bấm trực tiếp trên bản đồ MapLibre GL JS.
     *
     * @param  array<string, mixed>  $filters
     * @return array{items: array<int, array<string, mixed>>, meta: array<string, mixed>}
     */
    public function getMapPins(array $filters): array
    {
        $query = VietnamPoi::query();
        $this->applyPoiFilters($query, $filters);

        $totalInBbox = (clone $query)->count();
        $limit = max(1, min(2000, (int) ($filters['limit'] ?? 1200)));

        $rows = $query
            ->select([
                'id',
                'external_id',
                'source',
                'service_id',
                'name',
                'province_slug',
                'province_name',
                'address',
                'lat',
                'lng',
                'poi_category',
                'price_source',
                'estimated_cost_vnd',
                'estimated_duration_min',
                'image_url',
                'popularity_score',
            ])
            ->orderByRaw("CASE WHEN source = 'stb_service' THEN 0 ELSE 1 END ASC")
            ->orderByDesc('popularity_score')
            ->orderBy('id')
            ->limit($limit)
            ->get();

        $items = $rows->map(fn (VietnamPoi $poi) => [
            'id' => $poi->id,
            'external_id' => $poi->external_id,
            'source' => $poi->source,
            'service_id' => $poi->service_id,
            'is_bookable_stb' => $poi->service_id !== null,
            'name' => $poi->name,
            'province_slug' => $poi->province_slug,
            'province_name' => $poi->province_name,
            'address' => $poi->address,
            'lat' => (float) $poi->lat,
            'lng' => (float) $poi->lng,
            'poi_category' => $poi->poi_category,
            'price_source' => $poi->price_source,
            'estimated_cost_vnd' => (int) $poi->estimated_cost_vnd,
            'estimated_duration_min' => (int) $poi->estimated_duration_min,
            'image_url' => $poi->image_url,
            'popularity_score' => round((float) $poi->popularity_score, 2),
        ])->values()->all();

        return [
            'items' => $items,
            'meta' => [
                'total_in_bbox' => $totalInBbox,
                'returned' => count($items),
                'limit' => $limit,
            ],
        ];
    }

    /**
     * Áp dụng thống nhất bộ lọc POI (bbox chuỗi hoặc min_lat/max_lat rời, smart_group, near_lat/lng, tìm kiếm không dấu).
     *
     * @param  Builder<VietnamPoi>  $query
     * @param  array<string, mixed>  $filters
     */
    private function applyPoiFilters($query, array $filters): void
    {
        if (! empty($filters['province_slug'])) {
            $query->where('province_slug', (string) $filters['province_slug']);
        }
        if (! empty($filters['sub_location_slug'])) {
            $query->where('sub_location_slug', (string) $filters['sub_location_slug']);
        }
        if (! empty($filters['poi_category'])) {
            $query->where('poi_category', (string) $filters['poi_category']);
        }
        if (! empty($filters['smart_group'])) {
            $groupMap = [
                'destination' => ['attraction', 'nature', 'entertainment'],
                'food' => ['food'],
                'cafe' => ['cafe'],
                'nightlife' => ['shopping_nightlife'],
                'other' => ['shopping_nightlife', 'entertainment'],
                'stay' => ['stay', 'stb_service'],
            ];
            $cats = $groupMap[(string) $filters['smart_group']] ?? null;
            if ($cats !== null) {
                $query->whereIn('poi_category', $cats);
            }
        }
        if (! empty($filters['source'])) {
            $query->where('source', (string) $filters['source']);
        }

        // Lọc lân cận tọa độ khi người dùng chạm trực tiếp vào 1 nhãn trên bản đồ
        if (isset($filters['near_lat'], $filters['near_lng']) && $filters['near_lat'] !== '' && $filters['near_lng'] !== '') {
            $nLat = (float) $filters['near_lat'];
            $nLng = (float) $filters['near_lng'];
            $radM = max(50, min(5000, (int) ($filters['radius_m'] ?? 250)));
            $dDeg = ($radM / 1000.0) / 111.0;
            $query->whereBetween('lat', [$nLat - $dDeg, $nLat + $dDeg])
                ->whereBetween('lng', [$nLng - $dDeg * 1.1, $nLng + $dDeg * 1.1]);
        }

        // Lọc theo bounding box của bản đồ: hỗ trợ cả bbox="min_lat,min_lng,max_lat,max_lng" lẫn 4 tham số rời
        $minLat = null;
        $minLng = null;
        $maxLat = null;
        $maxLng = null;

        if (! empty($filters['bbox']) && is_string($filters['bbox'])) {
            $parts = array_map('trim', explode(',', $filters['bbox']));
            if (count($parts) === 4) {
                [$minLat, $minLng, $maxLat, $maxLng] = array_map('floatval', $parts);
            }
        } elseif (
            isset($filters['min_lat'], $filters['min_lng'], $filters['max_lat'], $filters['max_lng'])
            && $filters['min_lat'] !== '' && $filters['min_lng'] !== ''
            && $filters['max_lat'] !== '' && $filters['max_lng'] !== ''
        ) {
            $minLat = (float) $filters['min_lat'];
            $minLng = (float) $filters['min_lng'];
            $maxLat = (float) $filters['max_lat'];
            $maxLng = (float) $filters['max_lng'];
        }

        if ($minLat !== null && $minLng !== null && $maxLat !== null && $maxLng !== null) {
            if ($minLat <= $maxLat && $minLng <= $maxLng) {
                $query->whereBetween('lat', [$minLat, $maxLat])
                    ->whereBetween('lng', [$minLng, $maxLng]);
            }
        }

        $q = trim((string) ($filters['q'] ?? ''));
        if ($q !== '') {
            $qUnaccent = Str::lower(Str::ascii($q));
            $likeOp = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($sub) use ($q, $qUnaccent, $likeOp) {
                $sub->where('name_unaccent', $likeOp, '%'.$qUnaccent.'%')
                    ->orWhere('name', $likeOp, '%'.$q.'%')
                    ->orWhere('address', $likeOp, '%'.$q.'%');
            });
        }
    }

    /**
     * Parse yêu cầu tiếng Việt qua AI #1.
     *
     * @return array<string, mixed>
     */
    public function parsePrompt(string $text): array
    {
        $res = $this->aiClient->parseTripPrompt($text);
        if ($res === null) {
            throw new HttpException(503, 'Dịch vụ AI Trip Planner hiện đang bận hoặc chưa sẵn sàng. Vui lòng thử lại sau.');
        }

        return $res;
    }

    /**
     * Sinh lịch trình bằng AI tự huấn luyện (#1 NLU -> #2 CatBoost -> #3 TOPTW-B) + HybridRoutingService OSRM polyline.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function generateWithAi(User $user, array $input): array
    {
        $payload = [
            'mode' => (string) ($input['mode'] ?? (! empty($input['prompt']) ? 'prompt' : 'form')),
        ];
        if (! empty($input['prompt'])) {
            $payload['prompt'] = (string) $input['prompt'];
        }

        // Tự động suy luận days_count từ start_date -> end_date nếu người dùng chọn lịch ngày đi - ngày về
        if (! empty($input['start_date']) && ! empty($input['end_date']) && empty($input['days_count'])) {
            $d1 = Carbon::parse((string) $input['start_date'])->startOfDay();
            $d2 = Carbon::parse((string) $input['end_date'])->startOfDay();
            $input['days_count'] = max(1, min(14, (int) $d1->diffInDays($d2) + 1));
        }

        if (! empty($input['legs']) && is_array($input['legs'])) {
            $payload['legs'] = array_values(array_map(fn (array $lg) => [
                'province_slug' => (string) $lg['province_slug'],
                'hub_slug' => $lg['hub_slug'] ?? null,
                'days_count' => max(1, min(7, (int) ($lg['days_count'] ?? 2))),
            ], $input['legs']));
        }

        $overrideKeys = [
            'province_slug',
            'hub_slug',
            'days_count',
            'travelers_count',
            'budget_vnd',
            'max_pois_per_day',
            'group_type',
            'pace',
            'vibe_tags',
            'avoid_tags',
            'budget_flex_pct',
        ];
        $overrides = [];
        foreach ($overrideKeys as $key) {
            if (array_key_exists($key, $input) && $input[$key] !== null && $input[$key] !== '') {
                $overrides[$key] = $input[$key];
            }
        }
        if ($overrides !== []) {
            $payload['overrides'] = $overrides;
        }

        // Gửi kèm danh sách dịch vụ STB sống từ PostgreSQL (phủ 34 tỉnh/thành) theo đúng tỉnh hoặc toàn quốc cho đa chặng
        $targetProvs = [];
        if (! empty($payload['legs'])) {
            foreach ($payload['legs'] as $lg) {
                $targetProvs[] = (string) $lg['province_slug'];
            }
        } elseif (! empty($input['province_slug'])) {
            $targetProvs[] = (string) $input['province_slug'];
        }
        $targetProvs = array_values(array_unique(array_filter($targetProvs)));

        $liveStbQuery = VietnamPoi::query()->where('source', 'stb_service');
        if ($targetProvs !== []) {
            $liveStbQuery->whereIn('province_slug', $targetProvs);
        }
        $payload['live_stb_services'] = $liveStbQuery
            ->limit(200)
            ->get()
            ->map(fn (VietnamPoi $p) => [
                'external_id' => $p->external_id,
                'service_id' => $p->service_id,
                'name' => $p->name,
                'province_slug' => $p->province_slug,
                'sub_category' => $p->sub_category,
                'lat' => (float) $p->lat,
                'lng' => (float) $p->lng,
                'estimated_cost_vnd' => (int) $p->estimated_cost_vnd,
                'address' => $p->address,
                'image_url' => $p->image_url,
                'rating_score' => $p->rating_score,
            ])
            ->values()
            ->all();

        $aiResult = $this->aiClient->generateTripItinerary($payload);
        if ($aiResult === null) {
            throw new HttpException(503, 'Không thể kết nối AI Trip Planner để tạo lịch trình. Vui lòng thử lại sau.');
        }

        $parsed = $aiResult['parsed'] ?? [];
        $days = $aiResult['days'] ?? [];
        $stayAnchor = $aiResult['stay_anchor'] ?? null;
        $stayAnchors = is_array($aiResult['stay_anchors'] ?? null) ? $aiResult['stay_anchors'] : [];
        $legsMeta = is_array($aiResult['legs'] ?? null) ? $aiResult['legs'] : [];

        // Ánh xạ external_id -> bản ghi thật trong PostgreSQL vietnam_pois (để lấy poi_id, service_id, image_url mới nhất)
        $extIds = [];
        foreach ($days as $day) {
            foreach (($day['items'] ?? []) as $st) {
                if (! empty($st['external_id'])) {
                    $extIds[] = (string) $st['external_id'];
                }
            }
        }
        if (is_array($stayAnchor) && ! empty($stayAnchor['external_id'])) {
            $extIds[] = (string) $stayAnchor['external_id'];
        }
        foreach ($stayAnchors as $sa) {
            if (is_array($sa) && ! empty($sa['external_id'])) {
                $extIds[] = (string) $sa['external_id'];
            }
        }
        $poisByExt = $extIds !== []
            ? VietnamPoi::query()->whereIn('external_id', array_values(array_unique($extIds)))->get()->keyBy('external_id')
            : collect();

        $flatItems = [];
        foreach ($days as $day) {
            $dayNum = (int) ($day['day_number'] ?? 1);
            $sort = 1;
            foreach (($day['items'] ?? []) as $st) {
                $ext = (string) ($st['external_id'] ?? '');
                /** @var VietnamPoi|null $dbPoi */
                $dbPoi = $ext !== '' ? $poisByExt->get($ext) : null;

                $flatItems[] = [
                    'day_number' => $dayNum,
                    'sort_order' => $sort++,
                    'time_slot' => (string) ($st['time_slot'] ?? 'morning'),
                    'start_time' => $st['start_time'] ?? null,
                    'duration_min' => (int) ($st['duration_min'] ?? $dbPoi?->estimated_duration_min ?? 60),
                    'poi_id' => $dbPoi?->id,
                    'service_id' => $dbPoi?->service_id ?? ($st['service_id'] ?? null),
                    'external_id' => $ext !== '' ? $ext : null,
                    'custom_name' => (string) ($st['name'] ?? $dbPoi?->name ?? 'Địa điểm'),
                    'address' => $dbPoi?->address ?? ($st['address'] ?? null),
                    'lat' => (float) ($st['lat'] ?? $dbPoi?->lat ?? 0),
                    'lng' => (float) ($st['lng'] ?? $dbPoi?->lng ?? 0),
                    'poi_category' => (string) ($st['poi_category'] ?? $dbPoi?->poi_category ?? 'attraction'),
                    'price_source' => (string) ($st['price_source'] ?? $dbPoi?->price_source ?? 'ai_estimated'),
                    'estimated_cost_vnd' => max(0, (int) ($st['estimated_cost_vnd'] ?? $dbPoi?->estimated_cost_vnd ?? 0)),
                    'estimated_cost_low_vnd' => isset($st['estimated_cost_low_vnd']) ? (int) $st['estimated_cost_low_vnd'] : $dbPoi?->estimated_cost_low_vnd,
                    'estimated_cost_high_vnd' => isset($st['estimated_cost_high_vnd']) ? (int) $st['estimated_cost_high_vnd'] : $dbPoi?->estimated_cost_high_vnd,
                    'image_url' => $dbPoi?->image_url ?? ($st['image_url'] ?? null),
                    'notes' => null,
                    'ai_reason' => $st['ai_reason'] ?? null,
                ];
            }
        }

        // Bổ sung gợi ý lưu trú vào cuối ngày đầu của mỗi chặng (đơn chặng -> ngày 1; đa chặng -> ngày bắt đầu mỗi tỉnh)
        $staysToInsert = [];
        if (count($stayAnchors) >= 2 && $legsMeta !== []) {
            $legStartDay = [];
            $cursor = 1;
            foreach ($legsMeta as $lg) {
                $legStartDay[(int) ($lg['leg_index'] ?? 1)] = $cursor;
                $cursor += max(1, (int) ($lg['days_count'] ?? 1));
            }
            foreach ($stayAnchors as $sa) {
                if (is_array($sa) && ! empty($sa['name'])) {
                    $idx = (int) ($sa['leg_index'] ?? 1);
                    $staysToInsert[] = ['day' => $legStartDay[$idx] ?? 1, 'anchor' => $sa];
                }
            }
        } elseif (is_array($stayAnchor) && ! empty($stayAnchor['name'])) {
            $staysToInsert[] = ['day' => 1, 'anchor' => $stayAnchor];
        }

        foreach ($staysToInsert as $entry) {
            $sa = $entry['anchor'];
            $stayExt = (string) ($sa['external_id'] ?? '');
            /** @var VietnamPoi|null $stayPoi */
            $stayPoi = $stayExt !== '' ? $poisByExt->get($stayExt) : null;
            $flatItems[] = [
                'day_number' => (int) $entry['day'],
                'sort_order' => 99,
                'time_slot' => 'stay',
                'start_time' => '21:30',
                'duration_min' => 60,
                'poi_id' => $stayPoi?->id,
                'service_id' => $stayPoi?->service_id ?? ($sa['service_id'] ?? null),
                'external_id' => $stayExt !== '' ? $stayExt : null,
                'custom_name' => (string) $sa['name'],
                'address' => $stayPoi?->address ?? ($sa['address'] ?? null),
                'lat' => (float) $sa['lat'],
                'lng' => (float) $sa['lng'],
                'poi_category' => $stayPoi?->poi_category ?? 'stay',
                'price_source' => (string) ($sa['price_source'] ?? 'ai_estimated'),
                'estimated_cost_vnd' => max(0, (int) ($sa['total_stay_cost_vnd'] ?? $sa['nightly_cost_vnd'] ?? 0)),
                'estimated_cost_low_vnd' => null,
                'estimated_cost_high_vnd' => null,
                'image_url' => $stayPoi?->image_url ?? ($sa['image_url'] ?? null),
                'notes' => sprintf(
                    'Lưu trú gợi ý (%d phòng × %d đêm)',
                    (int) ($sa['rooms'] ?? 1),
                    (int) ($sa['nights'] ?? 1)
                ),
                'ai_reason' => 'Điểm lưu trú trung tâm phù hợp ngân sách & nhóm du lịch',
            ];
        }

        $provSlug = (string) ($parsed['province_slug'] ?? $input['province_slug'] ?? 'da-nang');
        $provName = (string) ($parsed['province_name'] ?? $this->resolveProvinceName($provSlug));
        $daysCount = max(1, (int) ($parsed['days_count'] ?? 2));
        $title = ! empty($input['title'])
            ? (string) $input['title']
            : sprintf('Khám phá %s %dN%dĐ', str_replace(['Thành phố ', 'Tỉnh '], '', $provName), $daysCount, max(0, $daysCount - 1));

        $save = array_key_exists('save', $input) ? (bool) $input['save'] : true;
        if (! $save) {
            return [
                'saved' => false,
                'parsed' => $parsed,
                'summary' => $aiResult['summary'] ?? [],
                'stay_anchor' => $stayAnchor,
                'items' => $flatItems,
                'latency_breakdown_ms' => $aiResult['latency_breakdown_ms'] ?? [],
            ];
        }

        $startDate = ! empty($input['start_date']) ? (string) $input['start_date'] : now()->addDays(2)->format('Y-m-d');
        $endDate = ! empty($input['end_date'])
            ? (string) $input['end_date']
            : Carbon::parse($startDate)->addDays(max(0, $daysCount - 1))->format('Y-m-d');

        $itinerary = $this->createItinerary($user, [
            'title' => $title,
            'province_slug' => $provSlug,
            'province_name' => $provName,
            'hub_slug' => $parsed['hub_slug'] ?? null,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'days_count' => $daysCount,
            'travelers_count' => max(1, (int) ($parsed['travelers_count'] ?? 2)),
            'group_type' => (string) ($parsed['group_type'] ?? 'friends'),
            'budget_vnd' => isset($parsed['budget_vnd']) ? (int) $parsed['budget_vnd'] : null,
            'pace' => (string) ($parsed['pace'] ?? 'moderate'),
            'preferences' => [
                'vibe_tags' => $parsed['vibe_tags'] ?? [],
                'avoid_tags' => $parsed['avoid_tags'] ?? [],
                'max_pois_per_day' => $parsed['max_pois_per_day'] ?? null,
            ],
            'origin_mode' => 'ai_generated',
            'ai_prompt' => $input['prompt'] ?? null,
            'items' => $flatItems,
        ]);

        return [
            'saved' => true,
            'itinerary' => $this->formatItinerary($itinerary),
            'parsed' => $parsed,
            'ai_summary' => $aiResult['summary'] ?? [],
            'latency_breakdown_ms' => $aiResult['latency_breakdown_ms'] ?? [],
        ];
    }

    /**
     * Gợi ý 5 địa điểm thay thế gần cung đường nhất (ưu tiên AI #2+#3, có fallback PostgreSQL nếu AI service tắt).
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function suggestAlternatives(array $input): array
    {
        $aiRes = $this->aiClient->suggestTripAlternatives($input);
        if (is_array($aiRes) && isset($aiRes['alternatives'])) {
            $extIds = collect($aiRes['alternatives'])->pluck('external_id')->filter()->values()->all();
            $dbPois = $extIds !== []
                ? VietnamPoi::query()->whereIn('external_id', $extIds)->get()->keyBy('external_id')
                : collect();

            $enriched = collect($aiRes['alternatives'])->map(function (array $alt) use ($dbPois) {
                $dbPoi = ! empty($alt['external_id']) ? $dbPois->get($alt['external_id']) : null;
                $alt['poi_id'] = $dbPoi?->id;
                $alt['service_id'] = $dbPoi?->service_id ?? ($alt['service_id'] ?? null);
                $alt['image_url'] = $dbPoi?->image_url ?? ($alt['image_url'] ?? null);
                $alt['address'] = $dbPoi?->address ?? ($alt['address'] ?? null);

                return $alt;
            })->values()->all();

            return [
                'source' => 'ai_service',
                'alternatives' => $enriched,
                'latency_ms' => $aiRes['latency_ms'] ?? 0,
            ];
        }

        // Fallback PostgreSQL theo khoảng cách Haversine khi AI service chưa bật
        $prov = (string) $input['province_slug'];
        $cat = (string) ($input['poi_category'] ?? 'attraction');
        $curLat = (float) $input['current_lat'];
        $curLng = (float) $input['current_lng'];
        $excludeExt = array_values((array) ($input['exclude_external_ids'] ?? []));
        $limit = max(1, min(10, (int) ($input['limit'] ?? 5)));
        $curCost = (int) ($input['current_cost_vnd'] ?? 0);

        $cands = VietnamPoi::query()
            ->where('province_slug', $prov)
            ->where('poi_category', $cat)
            ->when($excludeExt !== [], fn ($q) => $q->whereNotIn('external_id', $excludeExt))
            ->orderByDesc('popularity_score')
            ->limit(80)
            ->get();

        $ranked = $cands->map(function (VietnamPoi $poi) use ($curLat, $curLng, $curCost) {
            $km = round($this->routingService->haversineKm($curLat, $curLng, (float) $poi->lat, (float) $poi->lng) * 1.32, 2);

            return [
                'poi_id' => $poi->id,
                'external_id' => $poi->external_id,
                'source' => $poi->source,
                'service_id' => $poi->service_id,
                'name' => $poi->name,
                'address' => $poi->address,
                'poi_category' => $poi->poi_category,
                'sub_category' => $poi->sub_category,
                'lat' => (float) $poi->lat,
                'lng' => (float) $poi->lng,
                'image_url' => $poi->image_url,
                'duration_min' => (int) $poi->estimated_duration_min,
                'estimated_cost_vnd' => (int) $poi->estimated_cost_vnd,
                'estimated_cost_low_vnd' => $poi->estimated_cost_low_vnd,
                'estimated_cost_high_vnd' => $poi->estimated_cost_high_vnd,
                'price_source' => $poi->price_source,
                'cost_confidence' => $poi->cost_confidence,
                'detour_km' => $km,
                'cost_diff_vnd' => (int) $poi->estimated_cost_vnd - $curCost,
                'ai2_score' => round((float) $poi->popularity_score, 3),
                'ai_reason' => sprintf('Cùng danh mục · cách điểm hiện tại ~%.1f km', $km),
            ];
        })->sortBy('detour_km')->take($limit)->values()->all();

        return [
            'source' => 'db_fallback',
            'alternatives' => $ranked,
            'latency_ms' => 0,
        ];
    }

    /**
     * Danh sách lịch trình của tôi.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listUserItineraries(User $user): array
    {
        return TripItinerary::query()
            ->where('user_id', $user->id)
            ->withCount('items')
            ->latest('updated_at')
            ->limit(50)
            ->get()
            ->map(fn (TripItinerary $it) => [
                'id' => $it->id,
                'title' => $it->title,
                'province_slug' => $it->province_slug,
                'province_name' => $it->province_name,
                'hub_slug' => $it->hub_slug,
                'start_date' => $it->start_date?->format('Y-m-d'),
                'end_date' => $it->end_date?->format('Y-m-d'),
                'days_count' => $it->days_count,
                'travelers_count' => $it->travelers_count,
                'group_type' => $it->group_type,
                'budget_vnd' => $it->budget_vnd,
                'origin_mode' => $it->origin_mode,
                'total_estimated_cost_vnd' => $it->total_estimated_cost_vnd,
                'total_distance_km' => round((float) $it->total_distance_km, 2),
                'total_travel_minutes' => $it->total_travel_minutes,
                'items_count' => (int) $it->items_count,
                'is_public' => (bool) $it->is_public,
                'clones_count' => (int) ($it->clones_count ?? 0),
                'shared_post_id' => $it->shared_post_id,
                'updated_at' => $it->updated_at?->toIso8601String(),
            ])
            ->all();
    }

    /**
     * Khám phá lịch trình công khai của cộng đồng (Tab Khám phá — có lọc tỉnh/từ khóa, sắp xếp phổ biến/mới nhất).
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function discoverPublicItineraries(array $filters): array
    {
        $query = TripItinerary::query()
            ->where('is_public', true)
            ->with([
                'user.socialProfile',
                'user.touristProfile',
                'items' => fn ($q) => $q->orderBy('day_number')->orderBy('sort_order')->limit(6),
            ])
            ->withCount('items');

        if (! empty($filters['province_slug'])) {
            $query->where('province_slug', (string) $filters['province_slug']);
        }

        $q = trim((string) ($filters['q'] ?? ''));
        if ($q !== '') {
            $likeOp = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($sub) use ($q, $likeOp) {
                $sub->where('title', $likeOp, '%'.$q.'%')
                    ->orWhere('province_name', $likeOp, '%'.$q.'%');
            });
        }

        $sort = (string) ($filters['sort'] ?? 'popular');
        if ($sort === 'newest') {
            $query->latest('updated_at');
        } else {
            $query->orderByDesc('clones_count')->latest('updated_at');
        }

        $perPage = max(1, min(30, (int) ($filters['per_page'] ?? 15)));
        $paginator = $query->paginate($perPage);

        $items = collect($paginator->items())->map(function (TripItinerary $it) {
            $authorName = $it->user?->socialProfile?->display_name
                ?? $it->user?->touristProfile?->name
                ?? 'Cộng đồng SocialTravel';
            $authorAvatar = $it->user?->socialProfile?->avatar_url;
            $coverImage = $it->items->pluck('image_url')->filter()->first();

            return [
                'id' => $it->id,
                'title' => $it->title,
                'province_slug' => $it->province_slug,
                'province_name' => $it->province_name,
                'days_count' => $it->days_count,
                'travelers_count' => $it->travelers_count,
                'group_type' => $it->group_type,
                'budget_vnd' => $it->budget_vnd,
                'total_estimated_cost_vnd' => $it->total_estimated_cost_vnd,
                'total_distance_km' => round((float) $it->total_distance_km, 2),
                'items_count' => (int) $it->items_count,
                'clones_count' => (int) ($it->clones_count ?? 0),
                'cover_image_url' => $coverImage,
                'highlights' => $it->items->take(4)->pluck('custom_name')->values()->all(),
                'author' => [
                    'name' => $authorName,
                    'avatar_url' => $authorAvatar,
                ],
                'updated_at' => $it->updated_at?->toIso8601String(),
            ];
        })->values()->all();

        return [
            'items' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    /**
     * Sao chép (Clone) một lịch trình công khai về tài khoản của người dùng & tăng clones_count + 1.
     *
     * @param  array<string, mixed>  $options
     */
    public function cloneItinerary(User $user, int $sourceId, array $options = []): TripItinerary
    {
        $source = $this->getItinerary($sourceId, $user, false);

        return DB::transaction(function () use ($user, $source, $options) {
            $daysCount = max(1, (int) $source->days_count);
            $startDate = ! empty($options['start_date'])
                ? (string) $options['start_date']
                : now()->addDays(3)->format('Y-m-d');
            $endDate = Carbon::parse($startDate)->addDays($daysCount - 1)->format('Y-m-d');

            $clone = TripItinerary::query()->create([
                'user_id' => $user->id,
                'title' => ! empty($options['title']) ? (string) $options['title'] : $source->title,
                'province_slug' => $source->province_slug,
                'province_name' => $source->province_name,
                'hub_slug' => $source->hub_slug,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'days_count' => $daysCount,
                'travelers_count' => max(1, (int) ($options['travelers_count'] ?? $source->travelers_count)),
                'group_type' => $source->group_type,
                'budget_vnd' => $options['budget_vnd'] ?? $source->budget_vnd,
                'pace' => $source->pace,
                'preferences' => $source->preferences ?? [],
                'origin_mode' => 'manual',
                'total_estimated_cost_vnd' => $source->total_estimated_cost_vnd,
                'total_distance_km' => $source->total_distance_km,
                'total_travel_minutes' => $source->total_travel_minutes,
                'is_public' => false,
                'cloned_from_id' => $source->id,
            ]);

            foreach ($source->items as $item) {
                TripItineraryItem::query()->create([
                    'itinerary_id' => $clone->id,
                    'day_number' => $item->day_number,
                    'sort_order' => $item->sort_order,
                    'time_slot' => $item->time_slot,
                    'start_time' => $item->start_time,
                    'duration_min' => $item->duration_min,
                    'poi_id' => $item->poi_id,
                    'service_id' => $item->service_id,
                    'external_id' => $item->external_id,
                    'custom_name' => $item->custom_name,
                    'address' => $item->address,
                    'lat' => $item->lat,
                    'lng' => $item->lng,
                    'poi_category' => $item->poi_category,
                    'price_source' => $item->price_source,
                    'estimated_cost_vnd' => $item->estimated_cost_vnd,
                    'estimated_cost_low_vnd' => $item->estimated_cost_low_vnd,
                    'estimated_cost_high_vnd' => $item->estimated_cost_high_vnd,
                    'image_url' => $item->image_url,
                    'notes' => $item->notes,
                    'distance_from_prev_km' => $item->distance_from_prev_km,
                    'travel_minutes_from_prev' => $item->travel_minutes_from_prev,
                    'route_geometry' => $item->route_geometry,
                    'route_source' => $item->route_source,
                    'ai_reason' => $item->ai_reason,
                ]);
            }

            $source->increment('clones_count');
            $this->recalculateTotalCost($clone);

            return $clone->fresh(['items']);
        });
    }

    /**
     * Tạo mới một lịch trình (thủ công hoặc từ bản nháp AI) + tính tuyến đường & tổng chi phí.
     *
     * @param  array<string, mixed>  $data
     */
    public function createItinerary(User $user, array $data): TripItinerary
    {
        $itinerary = DB::transaction(function () use ($user, $data) {
            $provSlug = (string) $data['province_slug'];
            $startDate = $data['start_date'] ?? null;
            $endDate = $data['end_date'] ?? null;
            $daysCount = max(1, (int) ($data['days_count'] ?? 2));
            if ($startDate && $endDate) {
                $d1 = Carbon::parse((string) $startDate)->startOfDay();
                $d2 = Carbon::parse((string) $endDate)->startOfDay();
                if ($d2->gte($d1)) {
                    $daysCount = max(1, min(14, (int) $d1->diffInDays($d2) + 1));
                }
            } elseif ($startDate && ! $endDate) {
                $endDate = Carbon::parse((string) $startDate)->addDays($daysCount - 1)->format('Y-m-d');
            }

            $itinerary = TripItinerary::query()->create([
                'user_id' => $user->id,
                'title' => (string) $data['title'],
                'province_slug' => $provSlug,
                'province_name' => (string) ($data['province_name'] ?? $this->resolveProvinceName($provSlug)),
                'hub_slug' => $data['hub_slug'] ?? null,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'days_count' => $daysCount,
                'travelers_count' => max(1, (int) ($data['travelers_count'] ?? 2)),
                'group_type' => (string) ($data['group_type'] ?? 'friends'),
                'budget_vnd' => isset($data['budget_vnd']) ? (int) $data['budget_vnd'] : null,
                'pace' => (string) ($data['pace'] ?? 'moderate'),
                'preferences' => $data['preferences'] ?? [],
                'members' => $data['members'] ?? null,
                'origin_mode' => (string) ($data['origin_mode'] ?? 'manual'),
                'ai_prompt' => $data['ai_prompt'] ?? null,
                'is_public' => (bool) ($data['is_public'] ?? false),
            ]);

            if (! empty($data['items']) && is_array($data['items'])) {
                $this->replaceItineraryItems($itinerary, $data['items']);
            }

            $this->recalculateTotalCost($itinerary);

            return $itinerary;
        });

        return $this->routingService->recalculateItinerary($itinerary);
    }

    /**
     * Xem chi tiết 1 lịch trình của chủ sở hữu (hoặc công khai nếu $requireOwner = false).
     */
    public function getItinerary(int $id, ?User $viewer, bool $requireOwner = true): TripItinerary
    {
        $itinerary = TripItinerary::query()->with(['items', 'user'])->find($id);
        if (! $itinerary) {
            throw new NotFoundHttpException('Không tìm thấy lịch trình du lịch.');
        }

        if ($requireOwner) {
            if (! $viewer || $itinerary->user_id !== $viewer->id) {
                throw new AccessDeniedHttpException('Bạn không có quyền truy cập lịch trình này.');
            }
        } elseif (! $itinerary->is_public && (! $viewer || $itinerary->user_id !== $viewer->id)) {
            throw new AccessDeniedHttpException('Lịch trình này chưa được chia sẻ công khai.');
        }

        return $itinerary;
    }

    /**
     * Cập nhật metadata & đồng bộ toàn bộ items của lịch trình (thêm/xóa/đổi thứ tự/sửa chi phí) + tính lại route.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateItinerary(User $user, int $id, array $data): TripItinerary
    {
        $itinerary = $this->getItinerary($id, $user, true);

        DB::transaction(function () use ($itinerary, $data) {
            $updatable = [
                'title',
                'province_slug',
                'province_name',
                'hub_slug',
                'start_date',
                'end_date',
                'days_count',
                'travelers_count',
                'group_type',
                'budget_vnd',
                'pace',
                'preferences',
                'members',
                'is_public',
            ];
            $patch = [];
            foreach ($updatable as $field) {
                if (array_key_exists($field, $data)) {
                    $patch[$field] = $data[$field];
                }
            }
            $effStart = $patch['start_date'] ?? $itinerary->start_date?->format('Y-m-d');
            $effEnd = $patch['end_date'] ?? $itinerary->end_date?->format('Y-m-d');
            if ($effStart && $effEnd) {
                $d1 = Carbon::parse((string) $effStart)->startOfDay();
                $d2 = Carbon::parse((string) $effEnd)->startOfDay();
                if ($d2->gte($d1)) {
                    $patch['days_count'] = max(1, min(14, (int) $d1->diffInDays($d2) + 1));
                }
            } elseif ($effStart && isset($patch['days_count']) && ! array_key_exists('end_date', $patch)) {
                $patch['end_date'] = Carbon::parse((string) $effStart)->addDays(max(0, (int) $patch['days_count'] - 1))->format('Y-m-d');
            }
            if (isset($patch['province_slug']) && empty($patch['province_name'])) {
                $patch['province_name'] = $this->resolveProvinceName((string) $patch['province_slug']);
            }
            if ($patch !== []) {
                $itinerary->fill($patch)->save();
            }

            if (array_key_exists('items', $data) && is_array($data['items'])) {
                $this->replaceItineraryItems($itinerary, $data['items']);
            }

            $this->recalculateTotalCost($itinerary);
        });

        return $this->routingService->recalculateItinerary($itinerary);
    }

    public function deleteItinerary(User $user, int $id): void
    {
        $itinerary = $this->getItinerary($id, $user, true);
        $itinerary->delete();
    }

    public function recalculateRoute(User $user, int $id): TripItinerary
    {
        $itinerary = $this->getItinerary($id, $user, true);
        $this->recalculateTotalCost($itinerary);

        return $this->routingService->recalculateItinerary($itinerary);
    }

    /**
     * Chia sẻ lịch trình lên MXH SocialTravelBooking (`posts`) kèm kiểm duyệt tự động AI.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function shareToSocial(User $user, int $id, array $input): array
    {
        $itinerary = $this->getItinerary($id, $user, true);
        $items = $itinerary->items()->get();

        // Tự động khởi tạo hồ sơ MXH mặc định nếu người dùng chưa bật social_profile
        $socialState = $this->socialService->getMyProfile($user);
        if (! ($socialState['social_active'] ?? false)) {
            $sugg = $socialState['suggestions'] ?? [];
            $baseUsername = ($sugg['username'] ?? 'traveler_'.$user->id);
            if (SocialProfile::query()->where('username', $baseUsername)->where('user_id', '!=', $user->id)->exists()) {
                $baseUsername = Str::limit($baseUsername, 18, '').'_'.$user->id;
            }
            $this->socialService->setupOrUpdateProfile($user, [
                'display_name' => $sugg['display_name'] ?? ('Traveler '.$user->id),
                'username' => $baseUsername,
                'bio' => 'Đam mê khám phá Việt Nam cùng SocialTravelBooking',
            ]);
            $user->refresh();
        }

        $caption = trim((string) ($input['caption'] ?? ''));
        $lines = [];
        if ($caption !== '') {
            $lines[] = $caption;
            $lines[] = '';
        }
        $lines[] = sprintf('🗺️ %s (%d ngày · %d người)', $itinerary->title, $itinerary->days_count, $itinerary->travelers_count);
        $lines[] = sprintf(
            '📍 %s · %.1f km · Dự trù ~%s đ',
            $itinerary->province_name,
            (float) $itinerary->total_distance_km,
            number_format((int) $itinerary->total_estimated_cost_vnd, 0, ',', '.')
        );

        foreach ($items->groupBy('day_number') as $dayNum => $dayItems) {
            $lines[] = "📅 Ngày {$dayNum}:";
            foreach ($dayItems as $st) {
                $timePrefix = $st->start_time ? "[{$st->start_time}] " : '';
                $costTag = $st->estimated_cost_vnd > 0
                    ? ' (~'.number_format((int) $st->estimated_cost_vnd, 0, ',', '.').'đ)'
                    : '';
                $lines[] = "  • {$timePrefix}{$st->custom_name}{$costTag}";
            }
        }

        $provTag = Str::of($itinerary->province_slug)->replace('-', '')->value();
        $lines[] = "#LichTrinhDuLich #SocialTravelBooking #{$provTag}";

        $firstItem = $items->first();
        $firstStbItem = $items->first(fn (TripItineraryItem $it) => $it->service_id !== null);
        $mediaUrls = $items->pluck('image_url')->filter()->unique()->take(4)->values()->all();

        $postPayload = [
            'content' => implode("\n", $lines),
            'location_name' => $itinerary->province_name,
            'latitude' => $firstItem ? (float) $firstItem->lat : null,
            'longitude' => $firstItem ? (float) $firstItem->lng : null,
            'service_id' => $firstStbItem?->service_id,
            'visibility' => (string) ($input['visibility'] ?? 'public'),
            'media_urls' => $mediaUrls,
            'tags' => ['LichTrinhDuLich', 'SocialTravelBooking', $provTag],
        ];

        $postResult = $this->socialService->createPost($user, $postPayload);
        $postId = $postResult['id'] ?? $postResult['post']['id'] ?? null;

        $itinerary->is_public = true;
        if ($postId) {
            $itinerary->shared_post_id = (int) $postId;
        }
        $itinerary->save();

        return [
            'itinerary' => $this->formatItinerary($itinerary->fresh(['items'])),
            'post' => $postResult,
        ];
    }

    /**
     * Chuẩn hóa JSON trả về cho 1 TripItinerary kèm nhóm theo ngày.
     *
     * @return array<string, mixed>
     */
    public function formatItinerary(TripItinerary $itinerary): array
    {
        $items = $itinerary->relationLoaded('items')
            ? $itinerary->items
            : $itinerary->items()->get();

        $formattedItems = $items->map(fn (TripItineraryItem $it) => [
            'id' => $it->id,
            'day_number' => $it->day_number,
            'sort_order' => $it->sort_order,
            'time_slot' => $it->time_slot,
            'start_time' => $it->start_time,
            'duration_min' => $it->duration_min,
            'poi_id' => $it->poi_id,
            'service_id' => $it->service_id,
            'external_id' => $it->external_id,
            'custom_name' => $it->custom_name,
            'address' => $it->address,
            'lat' => (float) $it->lat,
            'lng' => (float) $it->lng,
            'poi_category' => $it->poi_category,
            'price_source' => $it->price_source,
            'estimated_cost_vnd' => $it->estimated_cost_vnd,
            'estimated_cost_low_vnd' => $it->estimated_cost_low_vnd,
            'estimated_cost_high_vnd' => $it->estimated_cost_high_vnd,
            'image_url' => $it->image_url,
            'notes' => $it->notes,
            'distance_from_prev_km' => round((float) $it->distance_from_prev_km, 2),
            'travel_minutes_from_prev' => (int) $it->travel_minutes_from_prev,
            'route_geometry' => $it->route_geometry,
            'route_source' => $it->route_source,
            'ai_reason' => $it->ai_reason,
            'is_bookable_stb' => $it->service_id !== null,
        ])->values()->all();

        $daysGrouped = [];
        for ($d = 1; $d <= max(1, (int) $itinerary->days_count); $d++) {
            $dayStops = array_values(array_filter($formattedItems, fn ($x) => (int) $x['day_number'] === $d));
            $daysGrouped[] = [
                'day_number' => $d,
                'total_km' => round(array_sum(array_column($dayStops, 'distance_from_prev_km')), 2),
                'total_travel_minutes' => (int) array_sum(array_column($dayStops, 'travel_minutes_from_prev')),
                'items' => $dayStops,
            ];
        }

        return [
            'id' => $itinerary->id,
            'user_id' => $itinerary->user_id,
            'title' => $itinerary->title,
            'province_slug' => $itinerary->province_slug,
            'province_name' => $itinerary->province_name,
            'hub_slug' => $itinerary->hub_slug,
            'start_date' => $itinerary->start_date?->format('Y-m-d'),
            'end_date' => $itinerary->end_date?->format('Y-m-d'),
            'days_count' => $itinerary->days_count,
            'travelers_count' => $itinerary->travelers_count,
            'group_type' => $itinerary->group_type,
            'budget_vnd' => $itinerary->budget_vnd,
            'pace' => $itinerary->pace,
            'preferences' => $itinerary->preferences ?? [],
            'members' => $itinerary->members ?? [],
            'origin_mode' => $itinerary->origin_mode,
            'ai_prompt' => $itinerary->ai_prompt,
            'total_estimated_cost_vnd' => $itinerary->total_estimated_cost_vnd,
            'total_distance_km' => round((float) $itinerary->total_distance_km, 2),
            'total_travel_minutes' => $itinerary->total_travel_minutes,
            'is_public' => (bool) $itinerary->is_public,
            'clones_count' => (int) ($itinerary->clones_count ?? 0),
            'cloned_from_id' => $itinerary->cloned_from_id,
            'shared_post_id' => $itinerary->shared_post_id,
            'days' => $daysGrouped,
            'items' => $formattedItems,
            'attributions' => config('trip_planner.map_attributions', []),
            'created_at' => $itinerary->created_at?->toIso8601String(),
            'updated_at' => $itinerary->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatPoi(VietnamPoi $poi): array
    {
        return [
            'id' => $poi->id,
            'external_id' => $poi->external_id,
            'source' => $poi->source,
            'service_id' => $poi->service_id,
            'is_bookable_stb' => $poi->service_id !== null,
            'name' => $poi->name,
            'province_slug' => $poi->province_slug,
            'province_name' => $poi->province_name,
            'sub_location_slug' => $poi->sub_location_slug,
            'address' => $poi->address,
            'lat' => (float) $poi->lat,
            'lng' => (float) $poi->lng,
            'poi_category' => $poi->poi_category,
            'sub_category' => $poi->sub_category,
            'vibe_tags' => $poi->vibe_tags ?? [],
            'suitable_slots' => $poi->suitable_slots ?? [],
            'opening_hours_raw' => $poi->opening_hours_raw,
            'price_source' => $poi->price_source,
            'cost_confidence' => $poi->cost_confidence,
            'estimated_cost_vnd' => (int) $poi->estimated_cost_vnd,
            'estimated_cost_low_vnd' => $poi->estimated_cost_low_vnd,
            'estimated_cost_high_vnd' => $poi->estimated_cost_high_vnd,
            'estimated_duration_min' => (int) $poi->estimated_duration_min,
            'popularity_score' => round((float) $poi->popularity_score, 4),
            'rating_score' => $poi->rating_score,
            'image_url' => $poi->image_url,
            'description' => $poi->description,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function replaceItineraryItems(TripItinerary $itinerary, array $items): void
    {
        $itinerary->items()->delete();
        $dayCounters = [];

        foreach ($items as $raw) {
            $dayNum = max(1, min(14, (int) ($raw['day_number'] ?? 1)));
            $dayCounters[$dayNum] = ($dayCounters[$dayNum] ?? 0) + 1;
            $sortOrder = isset($raw['sort_order']) ? (int) $raw['sort_order'] : $dayCounters[$dayNum];

            TripItineraryItem::query()->create([
                'itinerary_id' => $itinerary->id,
                'day_number' => $dayNum,
                'sort_order' => $sortOrder,
                'time_slot' => (string) ($raw['time_slot'] ?? 'morning'),
                'start_time' => ! empty($raw['start_time']) ? Str::limit((string) $raw['start_time'], 10, '') : null,
                'duration_min' => max(15, min(600, (int) ($raw['duration_min'] ?? 60))),
                'poi_id' => ! empty($raw['poi_id']) ? (int) $raw['poi_id'] : null,
                'service_id' => ! empty($raw['service_id']) ? (int) $raw['service_id'] : null,
                'external_id' => ! empty($raw['external_id']) ? Str::limit((string) $raw['external_id'], 120, '') : null,
                'custom_name' => Str::limit((string) ($raw['custom_name'] ?? $raw['name'] ?? 'Địa điểm tùy chỉnh'), 255, ''),
                'address' => ! empty($raw['address']) ? Str::limit((string) $raw['address'], 500, '') : null,
                'lat' => round((float) $raw['lat'], 7),
                'lng' => round((float) $raw['lng'], 7),
                'poi_category' => Str::limit((string) ($raw['poi_category'] ?? 'attraction'), 40, ''),
                'price_source' => Str::limit((string) ($raw['price_source'] ?? 'user_custom'), 40, ''),
                'estimated_cost_vnd' => max(0, (int) ($raw['estimated_cost_vnd'] ?? 0)),
                'estimated_cost_low_vnd' => isset($raw['estimated_cost_low_vnd']) ? max(0, (int) $raw['estimated_cost_low_vnd']) : null,
                'estimated_cost_high_vnd' => isset($raw['estimated_cost_high_vnd']) ? max(0, (int) $raw['estimated_cost_high_vnd']) : null,
                'image_url' => ! empty($raw['image_url']) ? (string) $raw['image_url'] : null,
                'notes' => ! empty($raw['notes']) ? (string) $raw['notes'] : null,
                'ai_reason' => ! empty($raw['ai_reason']) ? (string) $raw['ai_reason'] : null,
            ]);
        }

        // Re-index sort_order gọn gàng 1..N trong mỗi ngày
        $saved = $itinerary->items()->orderBy('day_number')->orderBy('sort_order')->orderBy('id')->get();
        foreach ($saved->groupBy('day_number') as $dayItems) {
            $seq = 1;
            foreach ($dayItems as $item) {
                if ((int) $item->sort_order !== $seq) {
                    $item->sort_order = $seq;
                    $item->save();
                }
                $seq++;
            }
        }
    }

    private function recalculateTotalCost(TripItinerary $itinerary): void
    {
        $trav = max(1, (int) $itinerary->travelers_count);
        $total = 0;
        foreach ($itinerary->items()->get() as $item) {
            if ($item->time_slot === 'stay' || $item->poi_category === 'stay') {
                $total += (int) $item->estimated_cost_vnd;
            } else {
                $total += ((int) $item->estimated_cost_vnd) * $trav;
            }
        }
        $itinerary->total_estimated_cost_vnd = $total;
        $itinerary->save();
    }

    /**
     * @return array<string, mixed>
     */
    private function loadGeoCatalog(): array
    {
        $candidates = [
            (string) config('trip_planner.geo_catalog_path'),
            base_path('../../docs/ai-trip-planner/vietnam_geo_catalog.json'),
        ];

        foreach ($candidates as $path) {
            if ($path !== '' && is_file($path)) {
                $decoded = json_decode((string) file_get_contents($path), true);
                if (is_array($decoded)) {
                    return $decoded;
                }
            }
        }

        return ['provinces_34' => [], 'key_hubs' => []];
    }

    private function resolveProvinceName(string $slug): string
    {
        $catalog = $this->loadGeoCatalog();
        foreach (($catalog['provinces_34'] ?? []) as $p) {
            if (($p['slug'] ?? '') === $slug) {
                return (string) $p['name'];
            }
        }

        return Str::title(str_replace('-', ' ', $slug));
    }
}

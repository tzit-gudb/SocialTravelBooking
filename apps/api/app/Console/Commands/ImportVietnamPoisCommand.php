<?php

namespace App\Console\Commands;

use App\Enums\ServiceStatus;
use App\Models\Service;
use App\Models\VietnamPoi;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ImportVietnamPoisCommand extends Command
{
    protected $signature = 'pois:import-vietnam
        {--file= : Đường dẫn file JSONL kho POI sạch toàn Việt Nam}
        {--stb-only : Chỉ đồng bộ các dịch vụ đã duyệt của SocialTravelBooking}
        {--chunk=1000 : Kích thước mỗi batch upsert}
        {--truncate : Xóa sạch bảng vietnam_pois trước khi import}';

    protected $description = 'Nạp kho POI thật toàn Việt Nam (OSM + Wikidata + AI #2 Cost/Duration) và đồng bộ bảng services của STB';

    /** @var array<string, array{lat: float, lng: float, province_slug: string, province_name: string}> */
    private const LOCATION_FALLBACK_COORDS = [
        'ha-noi' => ['lat' => 21.0285, 'lng' => 105.8542, 'province_slug' => 'ha-noi', 'province_name' => 'Thành phố Hà Nội'],
        'hue' => ['lat' => 16.4637, 'lng' => 107.5909, 'province_slug' => 'hue', 'province_name' => 'Thành phố Huế'],
        'hai-phong' => ['lat' => 20.8449, 'lng' => 106.6881, 'province_slug' => 'hai-phong', 'province_name' => 'Thành phố Hải Phòng'],
        'cat-ba' => ['lat' => 20.7278, 'lng' => 107.0482, 'province_slug' => 'hai-phong', 'province_name' => 'Thành phố Hải Phòng'],
        'da-nang' => ['lat' => 16.0544, 'lng' => 108.2022, 'province_slug' => 'da-nang', 'province_name' => 'Thành phố Đà Nẵng'],
        'hoi-an' => ['lat' => 15.8801, 'lng' => 108.3380, 'province_slug' => 'da-nang', 'province_name' => 'Thành phố Đà Nẵng'],
        'ban-dao-son-tra' => ['lat' => 16.1200, 'lng' => 108.2800, 'province_slug' => 'da-nang', 'province_name' => 'Thành phố Đà Nẵng'],
        'ba-na-hills' => ['lat' => 15.9959, 'lng' => 107.9881, 'province_slug' => 'da-nang', 'province_name' => 'Thành phố Đà Nẵng'],
        'tp-ho-chi-minh' => ['lat' => 10.7769, 'lng' => 106.7009, 'province_slug' => 'tp-ho-chi-minh', 'province_name' => 'Thành phố Hồ Chí Minh'],
        'vung-tau' => ['lat' => 10.3460, 'lng' => 107.0843, 'province_slug' => 'tp-ho-chi-minh', 'province_name' => 'Thành phố Hồ Chí Minh'],
        'con-dao' => ['lat' => 8.6830, 'lng' => 106.6060, 'province_slug' => 'tp-ho-chi-minh', 'province_name' => 'Thành phố Hồ Chí Minh'],
        'can-tho' => ['lat' => 10.0452, 'lng' => 105.7469, 'province_slug' => 'can-tho', 'province_name' => 'Thành phố Cần Thơ'],
        'quang-ninh' => ['lat' => 20.9599, 'lng' => 107.0425, 'province_slug' => 'quang-ninh', 'province_name' => 'Tỉnh Quảng Ninh'],
        'vinh-ha-long' => ['lat' => 20.9101, 'lng' => 107.1839, 'province_slug' => 'quang-ninh', 'province_name' => 'Tỉnh Quảng Ninh'],
        'lao-cai' => ['lat' => 22.3364, 'lng' => 103.8438, 'province_slug' => 'lao-cai', 'province_name' => 'Tỉnh Lào Cai'],
        'sa-pa' => ['lat' => 22.3364, 'lng' => 103.8438, 'province_slug' => 'lao-cai', 'province_name' => 'Tỉnh Lào Cai'],
        'ninh-binh' => ['lat' => 20.2506, 'lng' => 105.9745, 'province_slug' => 'ninh-binh', 'province_name' => 'Tỉnh Ninh Bình'],
        'khanh-hoa' => ['lat' => 12.2388, 'lng' => 109.1967, 'province_slug' => 'khanh-hoa', 'province_name' => 'Tỉnh Khánh Hòa'],
        'nha-trang' => ['lat' => 12.2388, 'lng' => 109.1967, 'province_slug' => 'khanh-hoa', 'province_name' => 'Tỉnh Khánh Hòa'],
        'lam-dong' => ['lat' => 11.9404, 'lng' => 108.4583, 'province_slug' => 'lam-dong', 'province_name' => 'Tỉnh Lâm Đồng'],
        'da-lat' => ['lat' => 11.9404, 'lng' => 108.4583, 'province_slug' => 'lam-dong', 'province_name' => 'Tỉnh Lâm Đồng'],
        'mui-ne' => ['lat' => 10.9333, 'lng' => 108.2872, 'province_slug' => 'lam-dong', 'province_name' => 'Tỉnh Lâm Đồng'],
        'an-giang' => ['lat' => 10.2270, 'lng' => 103.9630, 'province_slug' => 'an-giang', 'province_name' => 'Tỉnh An Giang'],
        'phu-quoc' => ['lat' => 10.2270, 'lng' => 103.9630, 'province_slug' => 'an-giang', 'province_name' => 'Tỉnh An Giang'],
        'gia-lai' => ['lat' => 13.7830, 'lng' => 109.2197, 'province_slug' => 'gia-lai', 'province_name' => 'Tỉnh Gia Lai'],
        'quy-nhon' => ['lat' => 13.7830, 'lng' => 109.2197, 'province_slug' => 'gia-lai', 'province_name' => 'Tỉnh Gia Lai'],
        'dak-lak' => ['lat' => 12.6667, 'lng' => 108.0500, 'province_slug' => 'dak-lak', 'province_name' => 'Tỉnh Đắk Lắk'],
        'quang-tri' => ['lat' => 17.4689, 'lng' => 106.6223, 'province_slug' => 'quang-tri', 'province_name' => 'Tỉnh Quảng Trị'],
        'quang-ngai' => ['lat' => 14.5960, 'lng' => 108.2950, 'province_slug' => 'quang-ngai', 'province_name' => 'Tỉnh Quảng Ngãi'],
        'tuyen-quang' => ['lat' => 23.2768, 'lng' => 105.3633, 'province_slug' => 'tuyen-quang', 'province_name' => 'Tỉnh Tuyên Quang'],
        'cao-bang' => ['lat' => 22.6657, 'lng' => 106.2579, 'province_slug' => 'cao-bang', 'province_name' => 'Tỉnh Cao Bằng'],
        'son-la' => ['lat' => 20.8442, 'lng' => 104.6435, 'province_slug' => 'son-la', 'province_name' => 'Tỉnh Sơn La'],
        'phu-tho' => ['lat' => 21.4567, 'lng' => 105.6439, 'province_slug' => 'phu-tho', 'province_name' => 'Tỉnh Phú Thọ'],
    ];

    public function handle(): int
    {
        $chunkSize = max(100, (int) $this->option('chunk'));
        $stbOnly = (bool) $this->option('stb-only');

        if ((bool) $this->option('truncate')) {
            DB::table('vietnam_pois')->delete();
            $this->warn('Đã xóa toàn bộ bản ghi cũ trong bảng vietnam_pois.');
        }

        $osmImported = 0;
        if (! $stbOnly) {
            $filePath = (string) ($this->option('file') ?: config('trip_planner.default_poi_jsonl_path'));
            if (! is_file($filePath)) {
                $this->error("Không tìm thấy file JSONL tại: {$filePath}");
                $this->line('Hãy chạy: apps/ai-service/.venv/Scripts/python.exe apps/ai-service/scripts/export_pois_jsonl.py trước, hoặc dùng --stb-only.');

                return self::FAILURE;
            }

            $this->info("Đang nạp kho POI Việt Nam từ {$filePath} (chunk={$chunkSize})...");
            $handle = fopen($filePath, 'rb');
            if ($handle === false) {
                $this->error("Không thể mở file: {$filePath}");

                return self::FAILURE;
            }

            $batch = [];
            $now = now()->toDateTimeString();

            while (($line = fgets($handle)) !== false) {
                $line = trim($line);
                if ($line === '') {
                    continue;
                }
                $row = json_decode($line, true);
                if (! is_array($row) || empty($row['external_id']) || empty($row['name'])) {
                    continue;
                }
                // Dịch vụ STB sẽ được đồng bộ trực tiếp từ bảng services ở bước 2 để luôn mới nhất
                if (($row['source'] ?? 'osm') === 'stb_service') {
                    continue;
                }

                $batch[] = [
                    'external_id' => Str::limit((string) $row['external_id'], 120, ''),
                    'source' => 'osm',
                    'service_id' => null,
                    'name' => Str::limit((string) $row['name'], 255, ''),
                    'name_unaccent' => Str::limit(
                        (string) ($row['name_unaccent'] ?? Str::lower(Str::ascii((string) $row['name']))),
                        255,
                        ''
                    ),
                    'province_slug' => Str::limit((string) ($row['province_slug'] ?? 'ha-noi'), 80, ''),
                    'province_name' => Str::limit((string) ($row['province_name'] ?? 'Việt Nam'), 120, ''),
                    'sub_location_slug' => ! empty($row['sub_location_slug']) ? Str::limit((string) $row['sub_location_slug'], 80, '') : null,
                    'district_name' => ! empty($row['district_name']) ? Str::limit((string) $row['district_name'], 120, '') : null,
                    'address' => ! empty($row['address']) ? Str::limit((string) $row['address'], 500, '') : null,
                    'lat' => round((float) $row['lat'], 7),
                    'lng' => round((float) $row['lng'], 7),
                    'poi_category' => Str::limit((string) ($row['poi_category'] ?? 'attraction'), 40, ''),
                    'sub_category' => ! empty($row['sub_category']) ? Str::limit((string) $row['sub_category'], 80, '') : null,
                    'vibe_tags' => json_encode(array_values((array) ($row['vibe_tags'] ?? [])), JSON_UNESCAPED_UNICODE),
                    'suitable_slots' => json_encode(array_values((array) ($row['suitable_slots'] ?? ['morning', 'afternoon'])), JSON_UNESCAPED_UNICODE),
                    'opening_hours_raw' => ! empty($row['opening_hours_raw']) ? (string) $row['opening_hours_raw'] : null,
                    'price_source' => Str::limit((string) ($row['price_source'] ?? 'ai_estimated'), 40, ''),
                    'cost_confidence' => Str::limit((string) ($row['cost_confidence'] ?? 'medium'), 20, ''),
                    'estimated_cost_vnd' => max(0, (int) ($row['estimated_cost_vnd'] ?? 0)),
                    'estimated_cost_low_vnd' => isset($row['estimated_cost_low_vnd']) ? max(0, (int) $row['estimated_cost_low_vnd']) : null,
                    'estimated_cost_high_vnd' => isset($row['estimated_cost_high_vnd']) ? max(0, (int) $row['estimated_cost_high_vnd']) : null,
                    'estimated_duration_min' => max(15, min(600, (int) ($row['estimated_duration_min'] ?? 60))),
                    'popularity_score' => (float) ($row['popularity_score'] ?? 0.0),
                    'rating_score' => isset($row['rating_score']) ? (float) $row['rating_score'] : null,
                    'image_url' => ! empty($row['image_url']) ? (string) $row['image_url'] : null,
                    'wikidata_id' => ! empty($row['wikidata_id']) ? Str::limit((string) $row['wikidata_id'], 40, '') : null,
                    'description' => ! empty($row['description']) ? (string) $row['description'] : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                if (count($batch) >= $chunkSize) {
                    $this->upsertBatch($batch);
                    $osmImported += count($batch);
                    $batch = [];
                }
            }

            if ($batch !== []) {
                $this->upsertBatch($batch);
                $osmImported += count($batch);
            }

            fclose($handle);
            $this->info("Đã nạp/cập nhật {$osmImported} POI từ OSM + AI #2.");
        }

        $stbCount = $this->syncStbServices();
        $total = VietnamPoi::query()->count();
        $this->info("Đã đồng bộ {$stbCount} dịch vụ SocialTravelBooking (official_stb). Tổng bảng vietnam_pois: {$total} điểm.");

        return self::SUCCESS;
    }

    /**
     * @param  array<int, array<string, mixed>>  $batch
     */
    private function upsertBatch(array $batch): void
    {
        VietnamPoi::query()->upsert(
            $batch,
            ['external_id'],
            [
                'source',
                'service_id',
                'name',
                'name_unaccent',
                'province_slug',
                'province_name',
                'sub_location_slug',
                'district_name',
                'address',
                'lat',
                'lng',
                'poi_category',
                'sub_category',
                'vibe_tags',
                'suitable_slots',
                'opening_hours_raw',
                'price_source',
                'cost_confidence',
                'estimated_cost_vnd',
                'estimated_cost_low_vnd',
                'estimated_cost_high_vnd',
                'estimated_duration_min',
                'popularity_score',
                'rating_score',
                'image_url',
                'wikidata_id',
                'description',
                'updated_at',
            ]
        );
    }

    private function syncStbServices(): int
    {
        $services = Service::query()
            ->with(['location.parent', 'coverMedia', 'category'])
            ->where('status', ServiceStatus::Active->value)
            ->get();

        $now = now()->toDateTimeString();
        $rows = [];
        foreach ($services as $idx => $svc) {
            $loc = $svc->location;
            $parent = $loc?->parent;
            $locSlug = $loc?->slug ?: 'da-nang';
            $provSlug = $parent?->slug ?: $locSlug;
            $provName = $parent?->name ?: ($loc?->name ?: 'Thành phố Đà Nẵng');

            $geoMatch = self::LOCATION_FALLBACK_COORDS[$locSlug]
                ?? self::LOCATION_FALLBACK_COORDS[$provSlug]
                ?? null;
            $geo = $geoMatch ?? self::LOCATION_FALLBACK_COORDS['da-nang'];
            $resolvedProvSlug = $geoMatch ? $geoMatch['province_slug'] : $provSlug;

            // Ưu tiên tọa độ thật lưu trên bảng services; fallback theo tâm địa điểm + lệch nhỏ xác định
            if ($svc->latitude !== null && $svc->longitude !== null) {
                $lat = round((float) $svc->latitude, 7);
                $lng = round((float) $svc->longitude, 7);
            } else {
                $angle = (($svc->id * 137.5) % 360) * M_PI / 180.0;
                $radiusDeg = 0.006 + (($idx % 7) * 0.003);
                $lat = round($geo['lat'] + sin($angle) * $radiusDeg, 7);
                $lng = round($geo['lng'] + cos($angle) * $radiusDeg, 7);
            }

            $isStay = in_array($svc->type, ['hotel', 'homestay'], true);
            $vibes = match ($svc->type) {
                'hotel' => ['luxury_resort', 'family_kid_friendly'],
                'homestay' => ['photo_checkin', 'cafe_chill', 'family_kid_friendly'],
                'tour' => ['photo_checkin', 'culture_history', 'nature'],
                default => ['budget_backpack'],
            };
            $slots = $isStay ? ['stay'] : ['morning', 'afternoon'];
            $price = max(0, (int) round((float) $svc->base_price));

            $rows[] = [
                'external_id' => 'stb:service:'.$svc->id,
                'source' => 'stb_service',
                'service_id' => $svc->id,
                'name' => Str::limit($svc->name, 255, ''),
                'name_unaccent' => Str::limit(Str::lower(Str::ascii($svc->name)), 255, ''),
                'province_slug' => $resolvedProvSlug,
                'province_name' => $provName,
                'sub_location_slug' => $parent ? $locSlug : null,
                'district_name' => null,
                'address' => $svc->address ? Str::limit($svc->address, 500, '') : null,
                'lat' => $lat,
                'lng' => $lng,
                'poi_category' => 'stb_service',
                'sub_category' => $svc->type,
                'vibe_tags' => json_encode($vibes, JSON_UNESCAPED_UNICODE),
                'suitable_slots' => json_encode($slots, JSON_UNESCAPED_UNICODE),
                'opening_hours_raw' => null,
                'price_source' => 'official_stb',
                'cost_confidence' => 'high',
                'estimated_cost_vnd' => $price,
                'estimated_cost_low_vnd' => $price,
                'estimated_cost_high_vnd' => $price,
                'estimated_duration_min' => $svc->type === 'tour' ? 180 : 60,
                'popularity_score' => min(1.0, 0.78 + ((float) ($svc->rating_avg ?? 4.5) / 25.0)),
                'rating_score' => $svc->rating_avg ? (float) $svc->rating_avg : null,
                'image_url' => $svc->coverMedia?->url,
                'wikidata_id' => null,
                'description' => $svc->description ? Str::limit(strip_tags($svc->description), 400) : null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            $this->upsertBatch($rows);
        }

        return count($rows);
    }
}

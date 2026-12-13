<?php

namespace Database\Seeders;

use App\Models\TripItinerary;
use App\Models\TripItineraryItem;
use App\Models\User;
use App\Models\VietnamPoi;
use App\Services\HybridRoutingService;
use Illuminate\Database\Seeder;

class PublicTripItinerariesSeeder extends Seeder
{
    /**
     * Seed 8 lịch trình mẫu công khai thực tế từ kho POI & dịch vụ STB thật cho Tab Khám phá.
     */
    public function run(): void
    {
        $author = User::query()->where('email', 'tranhoangviet@gmail.com')->first()
            ?? User::query()->where('role', 'tourist')->first()
            ?? User::query()->first();

        if (! $author) {
            return;
        }

        $routing = app(HybridRoutingService::class);
        $templates = [
            ['title' => 'Đà Lạt 3N2Đ Săn Mây, Cafe Đồi Thông & Ẩm Thực Ấm Áp', 'prov' => 'lam-dong', 'prov_name' => 'Tỉnh Lâm Đồng', 'hub' => 'da-lat', 'days' => 3, 'trav' => 2, 'group' => 'couple', 'budget' => 5500000, 'clones' => 48],
            ['title' => 'Phú Quốc 3N2Đ Biển Xanh, Lặn San Hô & Hải Sản Làng Chài', 'prov' => 'an-giang', 'prov_name' => 'Tỉnh An Giang', 'hub' => 'phu-quoc', 'days' => 3, 'trav' => 4, 'group' => 'family', 'budget' => 14000000, 'clones' => 39],
            ['title' => 'Đà Nẵng – Hội An 3N2Đ Trọn Vẹn Biển Mỹ Khê & Phố Cổ Đèn Lồng', 'prov' => 'da-nang', 'prov_name' => 'Thành phố Đà Nẵng', 'hub' => 'da-nang', 'days' => 3, 'trav' => 4, 'group' => 'friends', 'budget' => 9800000, 'clones' => 54],
            ['title' => 'Sa Pa 2N1Đ Săn Mây Fansipan, Bản Cát Cát & Cá Hồi Tây Bắc', 'prov' => 'lao-cai', 'prov_name' => 'Tỉnh Lào Cai', 'hub' => 'sa-pa', 'days' => 2, 'trav' => 2, 'group' => 'couple', 'budget' => 4200000, 'clones' => 31],
            ['title' => 'Huế 2N1Đ Dấu Ấn Cố Đô, Sông Hương & Ẩm Thực Cung Đình', 'prov' => 'hue', 'prov_name' => 'Thành phố Huế', 'hub' => 'hue', 'days' => 2, 'trav' => 2, 'group' => 'couple', 'budget' => 3800000, 'clones' => 27],
            ['title' => 'Nha Trang 3N2Đ Đảo Xanh Hòn Mun & Thư Giãn Biển Trần Phú', 'prov' => 'khanh-hoa', 'prov_name' => 'Tỉnh Khánh Hòa', 'hub' => 'nha-trang', 'days' => 3, 'trav' => 4, 'group' => 'friends', 'budget' => 11000000, 'clones' => 34],
            ['title' => 'Hà Nội 2N1Đ Phố Cổ 36 Phố Phường, Di Sản & Food Tour', 'prov' => 'ha-noi', 'prov_name' => 'Thành phố Hà Nội', 'hub' => 'ha-noi', 'days' => 2, 'trav' => 2, 'group' => 'friends', 'budget' => 3600000, 'clones' => 42],
            ['title' => 'Ninh Bình 2N1Đ Non Nước Tràng An, Hang Múa & Cố Đô Hoa Lư', 'prov' => 'ninh-binh', 'prov_name' => 'Tỉnh Ninh Bình', 'hub' => 'ninh-binh', 'days' => 2, 'trav' => 4, 'group' => 'family', 'budget' => 6200000, 'clones' => 29],
        ];

        $prevOsrm = config('trip_planner.osrm_enabled');
        config(['trip_planner.osrm_enabled' => false]);

        try {
            foreach ($templates as $tpl) {
                $exists = TripItinerary::query()
                    ->where('title', $tpl['title'])
                    ->where('is_public', true)
                    ->first();
                if ($exists) {
                    continue;
                }

                $stay = VietnamPoi::query()
                    ->where('province_slug', $tpl['prov'])
                    ->where('source', 'stb_service')
                    ->whereIn('sub_category', ['hotel', 'homestay'])
                    ->orderByDesc('popularity_score')
                    ->first();

                $sights = VietnamPoi::query()
                    ->where('province_slug', $tpl['prov'])
                    ->whereIn('poi_category', ['attraction', 'nature', 'entertainment'])
                    ->orderByDesc('popularity_score')
                    ->limit($tpl['days'] * 3)
                    ->get();

                $foods = VietnamPoi::query()
                    ->where('province_slug', $tpl['prov'])
                    ->where('poi_category', 'food')
                    ->orderByDesc('popularity_score')
                    ->limit($tpl['days'] * 2)
                    ->get();

                $cafes = VietnamPoi::query()
                    ->where('province_slug', $tpl['prov'])
                    ->where('poi_category', 'cafe')
                    ->orderByDesc('popularity_score')
                    ->limit($tpl['days'])
                    ->get();

                if ($sights->isEmpty()) {
                    continue;
                }

                $startDate = now()->addDays(7)->format('Y-m-d');
                $endDate = now()->addDays(7 + $tpl['days'] - 1)->format('Y-m-d');

                $itinerary = TripItinerary::query()->create([
                    'user_id' => $author->id,
                    'title' => $tpl['title'],
                    'province_slug' => $tpl['prov'],
                    'province_name' => $tpl['prov_name'],
                    'hub_slug' => $tpl['hub'],
                    'start_date' => $startDate,
                    'end_date' => $endDate,
                    'days_count' => $tpl['days'],
                    'travelers_count' => $tpl['trav'],
                    'group_type' => $tpl['group'],
                    'budget_vnd' => $tpl['budget'],
                    'pace' => 'moderate',
                    'origin_mode' => 'ai_generated',
                    'is_public' => true,
                    'clones_count' => $tpl['clones'],
                ]);

                $totalCost = 0;
                $sIdx = 0;
                $fIdx = 0;
                $cIdx = 0;

                for ($d = 1; $d <= $tpl['days']; $d++) {
                    $order = 1;
                    $dayCandidates = [
                        ['slot' => 'morning', 'time' => '08:30', 'poi' => $sights[$sIdx++] ?? null],
                        ['slot' => 'lunch', 'time' => '12:00', 'poi' => $foods[$fIdx++] ?? null],
                        ['slot' => 'afternoon', 'time' => '14:30', 'poi' => $cafes[$cIdx++] ?? ($sights[$sIdx++] ?? null)],
                        ['slot' => 'dinner', 'time' => '18:30', 'poi' => $foods[$fIdx++] ?? null],
                    ];

                    foreach ($dayCandidates as $entry) {
                        /** @var VietnamPoi|null $p */
                        $p = $entry['poi'];
                        if (! $p) {
                            continue;
                        }
                        TripItineraryItem::query()->create([
                            'itinerary_id' => $itinerary->id,
                            'day_number' => $d,
                            'sort_order' => $order++,
                            'time_slot' => $entry['slot'],
                            'start_time' => $entry['time'],
                            'duration_min' => (int) ($p->estimated_duration_min ?: 75),
                            'poi_id' => $p->id,
                            'service_id' => $p->service_id,
                            'external_id' => $p->external_id,
                            'custom_name' => $p->name,
                            'address' => $p->address,
                            'lat' => $p->lat,
                            'lng' => $p->lng,
                            'poi_category' => $p->poi_category,
                            'price_source' => $p->price_source,
                            'estimated_cost_vnd' => (int) $p->estimated_cost_vnd,
                            'image_url' => $p->image_url,
                        ]);
                        $totalCost += ((int) $p->estimated_cost_vnd) * $tpl['trav'];
                    }

                    if ($d === 1 && $stay) {
                        $nights = max(1, $tpl['days'] - 1);
                        $rooms = max(1, (int) ceil($tpl['trav'] / 2));
                        $stayTotal = (int) $stay->estimated_cost_vnd * $nights * $rooms;
                        TripItineraryItem::query()->create([
                            'itinerary_id' => $itinerary->id,
                            'day_number' => 1,
                            'sort_order' => $order++,
                            'time_slot' => 'stay',
                            'start_time' => '21:00',
                            'duration_min' => 60,
                            'poi_id' => $stay->id,
                            'service_id' => $stay->service_id,
                            'external_id' => $stay->external_id,
                            'custom_name' => $stay->name,
                            'address' => $stay->address,
                            'lat' => $stay->lat,
                            'lng' => $stay->lng,
                            'poi_category' => 'stb_service',
                            'price_source' => 'official_stb',
                            'estimated_cost_vnd' => $stayTotal,
                            'image_url' => $stay->image_url,
                            'notes' => "Lưu trú gợi ý ({$rooms} phòng × {$nights} đêm)",
                        ]);
                        $totalCost += $stayTotal;
                    }
                }

                $itinerary->total_estimated_cost_vnd = $totalCost;
                $itinerary->save();
                $routing->recalculateItinerary($itinerary);
            }
        } finally {
            config(['trip_planner.osrm_enabled' => $prevOsrm]);
        }

        $this->command?->info('Đã seed 8 lịch trình mẫu công khai cho Tab Khám phá!');
    }
}

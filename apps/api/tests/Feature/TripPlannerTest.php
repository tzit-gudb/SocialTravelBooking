<?php

namespace Tests\Feature;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Enums\UserRole;
use App\Models\BusinessType;
use App\Models\Location;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\TripItinerary;
use App\Models\User;
use App\Models\VietnamPoi;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TripPlannerTest extends TestCase
{
    use DatabaseTransactions;

    private function createUser(string $role = 'tourist', string $prefix = 'tp'): User
    {
        return User::create([
            'email' => $prefix.'_'.Str::random(6).'@example.com',
            'password' => Hash::make('Secret@123'),
            'role' => $role,
            'status' => 'active',
            'social_active' => false,
        ]);
    }

    private function createApprovedService(string $locationSlug = 'da-lat'): Service
    {
        $provUser = $this->createUser(UserRole::Provider->value, 'tp_prov');
        $bt = BusinessType::firstOrCreate(
            ['slug' => 'hotel'],
            ['type' => 'hotel', 'name' => 'Khách sạn', 'description' => 'Lưu trú']
        );
        $provider = ProviderProfile::create([
            'user_id' => $provUser->id,
            'business_type_id' => $bt->id,
            'business_name' => 'Dalat Pine Stay '.Str::random(4),
            'business_email' => 'dalat_'.Str::random(5).'@example.com',
            'business_phone' => '0901234567',
            'status' => ProviderStatus::Approved,
        ]);
        $parent = Location::firstOrCreate(
            ['slug' => 'lam-dong'],
            ['name' => 'Tỉnh Lâm Đồng', 'country_code' => 'VN', 'is_popular' => true]
        );
        $location = Location::firstOrCreate(
            ['slug' => $locationSlug],
            ['name' => 'Đà Lạt', 'parent_id' => $parent->id, 'country_code' => 'VN', 'is_popular' => true]
        );

        return Service::create([
            'provider_id' => $provider->id,
            'location_id' => $location->id,
            'name' => 'STB Pine Resort Dalat '.Str::random(4),
            'slug' => 'stb-pine-resort-'.Str::lower(Str::random(6)),
            'description' => 'Resort view đồi thông Đà Lạt',
            'type' => 'hotel',
            'status' => ServiceStatus::Active->value,
            'base_price' => 1450000,
            'price_unit' => 'night',
            'address' => '12 Trần Hưng Đạo, Đà Lạt',
            'rating_avg' => 4.8,
        ]);
    }

    private function seedSamplePois(?Service $svc = null): array
    {
        $p1 = VietnamPoi::create([
            'external_id' => 'test:osm:dalat:1:'.Str::random(4),
            'source' => 'osm',
            'name' => 'Hồ Xuân Hương Đà Lạt',
            'name_unaccent' => 'ho xuan huong da lat',
            'province_slug' => 'lam-dong',
            'province_name' => 'Tỉnh Lâm Đồng',
            'sub_location_slug' => 'da-lat',
            'address' => 'Trung tâm Đà Lạt',
            'lat' => 11.9404,
            'lng' => 108.4425,
            'poi_category' => 'nature',
            'sub_category' => 'lake',
            'vibe_tags' => ['photo_checkin', 'mountain_cloud'],
            'suitable_slots' => ['morning', 'afternoon'],
            'price_source' => 'ai_estimated',
            'cost_confidence' => 'high',
            'estimated_cost_vnd' => 0,
            'estimated_duration_min' => 90,
            'popularity_score' => 0.92,
        ]);

        $p2 = VietnamPoi::create([
            'external_id' => 'test:osm:dalat:2:'.Str::random(4),
            'source' => 'osm',
            'name' => 'Tiệm Cà Phê Túi Mơ To',
            'name_unaccent' => 'tiem ca phe tui mo to',
            'province_slug' => 'lam-dong',
            'province_name' => 'Tỉnh Lâm Đồng',
            'sub_location_slug' => 'da-lat',
            'address' => 'Hẻm 31 Sào Nam, Đà Lạt',
            'lat' => 11.9512,
            'lng' => 108.4721,
            'poi_category' => 'cafe',
            'sub_category' => 'cafe',
            'vibe_tags' => ['cafe_chill', 'photo_checkin'],
            'suitable_slots' => ['morning', 'afternoon'],
            'price_source' => 'ai_estimated',
            'cost_confidence' => 'medium',
            'estimated_cost_vnd' => 65000,
            'estimated_duration_min' => 60,
            'popularity_score' => 0.88,
        ]);

        $p3 = VietnamPoi::create([
            'external_id' => 'test:osm:dalat:3:'.Str::random(4),
            'source' => 'osm',
            'name' => 'Quán Cà Phê Đồi Thông Chill',
            'name_unaccent' => 'quan ca phe doi thong chill',
            'province_slug' => 'lam-dong',
            'province_name' => 'Tỉnh Lâm Đồng',
            'sub_location_slug' => 'da-lat',
            'lat' => 11.9488,
            'lng' => 108.4680,
            'poi_category' => 'cafe',
            'sub_category' => 'cafe',
            'vibe_tags' => ['cafe_chill'],
            'suitable_slots' => ['morning', 'afternoon'],
            'price_source' => 'ai_estimated',
            'cost_confidence' => 'medium',
            'estimated_cost_vnd' => 55000,
            'estimated_duration_min' => 60,
            'popularity_score' => 0.80,
        ]);

        $pStb = null;
        if ($svc) {
            $pStb = VietnamPoi::create([
                'external_id' => 'test:stb:service:'.$svc->id,
                'source' => 'stb_service',
                'service_id' => $svc->id,
                'name' => $svc->name,
                'name_unaccent' => Str::lower(Str::ascii($svc->name)),
                'province_slug' => 'lam-dong',
                'province_name' => 'Tỉnh Lâm Đồng',
                'sub_location_slug' => 'da-lat',
                'lat' => 11.9380,
                'lng' => 108.4510,
                'poi_category' => 'stb_service',
                'sub_category' => 'hotel',
                'price_source' => 'official_stb',
                'cost_confidence' => 'high',
                'estimated_cost_vnd' => 1450000,
                'estimated_duration_min' => 60,
                'popularity_score' => 0.95,
                'rating_score' => 4.8,
            ]);
        }

        return [$p1, $p2, $p3, $pStb];
    }

    public function test_meta_and_poi_search_support_unaccent_bbox_and_stb_priority(): void
    {
        $svc = $this->createApprovedService();
        $this->seedSamplePois($svc);

        $metaRes = $this->getJson('/api/v1/trip-planner/meta');
        $metaRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.map_config.style_url', 'https://tiles.openfreemap.org/styles/positron');
        $this->assertCount(34, $metaRes->json('data.provinces'));
        $this->assertNotEmpty($metaRes->json('data.map_config.attributions'));

        // Tìm theo từ khóa không dấu + tỉnh
        $searchRes = $this->getJson('/api/v1/trip-planner/pois/search?q=xuan+huong&province_slug=lam-dong');
        $searchRes->assertOk()
            ->assertJsonPath('success', true);
        $names = collect($searchRes->json('data'))->pluck('name')->all();
        $this->assertContains('Hồ Xuân Hương Đà Lạt', $names);

        // Tìm theo map viewport bbox (STB service phải được ưu tiên lên đầu)
        $bboxRes = $this->getJson('/api/v1/trip-planner/pois/search?bbox=11.93,108.43,11.96,108.48&province_slug=lam-dong');
        $bboxRes->assertOk();
        $items = $bboxRes->json('data');
        $this->assertNotEmpty($items);
        $this->assertSame('stb_service', $items[0]['source']);
        $this->assertTrue($items[0]['is_bookable_stb']);
    }

    public function test_hybrid_routing_service_uses_osrm_cache_and_haversine_fallback(): void
    {
        Cache::flush();
        config(['trip_planner.osrm_enabled' => true, 'trip_planner.osrm_min_interval_ms' => 0]);

        Http::fake([
            'router.project-osrm.org/*' => Http::sequence()
                ->push([
                    'code' => 'Ok',
                    'routes' => [[
                        'distance' => 4200,
                        'duration' => 600,
                        'legs' => [[
                            'distance' => 4200,
                            'duration' => 600,
                            'steps' => [[
                                'geometry' => [
                                    'coordinates' => [
                                        [108.4425, 11.9404],
                                        [108.4580, 11.9450],
                                        [108.4721, 11.9512],
                                    ],
                                ],
                            ]],
                        ]],
                    ]],
                ], 200)
                ->push(['message' => 'busy'], 503),
        ]);

        $payload = [
            'points' => [
                ['lat' => 11.9404, 'lng' => 108.4425],
                ['lat' => 11.9512, 'lng' => 108.4721],
            ],
        ];

        $res1 = $this->postJson('/api/v1/trip-planner/route-metrics', $payload);
        $res1->assertOk()
            ->assertJsonPath('data.source', 'osrm')
            ->assertJsonPath('data.cached', false)
            ->assertJsonPath('data.total_distance_km', 4.2)
            ->assertJsonPath('data.total_travel_minutes', 10);

        // Lần gọi thứ 2 phải trúng Redis/Cache (không tiêu tốn request sequence thứ 2)
        $res2 = $this->postJson('/api/v1/trip-planner/route-metrics', $payload);
        $res2->assertOk()->assertJsonPath('data.cached', true);
        Http::assertSentCount(1);

        // Lần gọi với tọa độ khác sẽ chạm response 503 trong sequence -> tự fallback Haversine x 1.32
        $res3 = $this->postJson('/api/v1/trip-planner/route-metrics', [
            'points' => [
                ['lat' => 16.0544, 'lng' => 108.2022],
                ['lat' => 15.8801, 'lng' => 108.3380],
            ],
        ]);
        $res3->assertOk()
            ->assertJsonPath('data.source', 'haversine_fallback');
        $this->assertGreaterThan(20.0, (float) $res3->json('data.total_distance_km'));
    }

    public function test_itinerary_crud_custom_pin_ownership_and_social_share(): void
    {
        config(['trip_planner.osrm_enabled' => false]);
        $owner = $this->createUser('tourist', 'owner');
        $other = $this->createUser('tourist', 'other');
        $svc = $this->createApprovedService();
        [$p1, $p2] = $this->seedSamplePois($svc);

        Sanctum::actingAs($owner);

        // Tạo thủ công gồm POI thật + Ghim tùy chỉnh + Dịch vụ STB
        $createRes = $this->postJson('/api/v1/trip-planner/itineraries', [
            'title' => 'Đà Lạt tự túc cuối tuần',
            'province_slug' => 'lam-dong',
            'days_count' => 2,
            'travelers_count' => 2,
            'budget_vnd' => 4500000,
            'items' => [
                [
                    'day_number' => 1,
                    'sort_order' => 1,
                    'time_slot' => 'morning',
                    'poi_id' => $p1->id,
                    'custom_name' => $p1->name,
                    'lat' => $p1->lat,
                    'lng' => $p1->lng,
                    'poi_category' => 'nature',
                    'estimated_cost_vnd' => 0,
                ],
                [
                    'day_number' => 1,
                    'sort_order' => 2,
                    'time_slot' => 'afternoon',
                    'custom_name' => 'Quán bánh tráng nướng hẻm bí mật',
                    'lat' => 11.9460,
                    'lng' => 108.4510,
                    'poi_category' => 'food',
                    'price_source' => 'user_custom',
                    'estimated_cost_vnd' => 80000,
                ],
                [
                    'day_number' => 1,
                    'sort_order' => 3,
                    'time_slot' => 'stay',
                    'service_id' => $svc->id,
                    'custom_name' => $svc->name,
                    'lat' => 11.9380,
                    'lng' => 108.4510,
                    'poi_category' => 'stb_service',
                    'price_source' => 'official_stb',
                    'estimated_cost_vnd' => 1450000,
                ],
            ],
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total_estimated_cost_vnd', 1610000); // 80k*2 + 1450k stay

        $itineraryId = (int) $createRes->json('data.id');
        $this->assertGreaterThan(0, (float) $createRes->json('data.total_distance_km'));

        // Cập nhật đổi thứ tự & sửa chi phí dự trù
        $updateRes = $this->putJson("/api/v1/trip-planner/itineraries/{$itineraryId}", [
            'title' => 'Đà Lạt 2N1Đ nâng cấp',
            'items' => [
                [
                    'day_number' => 1,
                    'sort_order' => 1,
                    'time_slot' => 'morning',
                    'poi_id' => $p2->id,
                    'custom_name' => $p2->name,
                    'lat' => $p2->lat,
                    'lng' => $p2->lng,
                    'poi_category' => 'cafe',
                    'estimated_cost_vnd' => 100000,
                ],
            ],
        ]);
        $updateRes->assertOk()
            ->assertJsonPath('data.title', 'Đà Lạt 2N1Đ nâng cấp')
            ->assertJsonPath('data.total_estimated_cost_vnd', 200000);

        // User khác không được xem/sửa lịch trình private
        Sanctum::actingAs($other);
        $this->getJson("/api/v1/trip-planner/itineraries/{$itineraryId}")->assertForbidden();
        $this->getJson("/api/v1/trip-planner/public/{$itineraryId}")->assertForbidden();

        // Chủ sở hữu chia sẻ lên MXH
        Sanctum::actingAs($owner);
        $shareRes = $this->postJson("/api/v1/trip-planner/itineraries/{$itineraryId}/share", [
            'caption' => 'Vừa lên xong lịch trình Đà Lạt cực chill!',
        ]);
        $shareRes->assertCreated()
            ->assertJsonPath('data.itinerary.is_public', true);
        $sharedPostId = $shareRes->json('data.itinerary.shared_post_id');
        $this->assertNotNull($sharedPostId);
        $this->assertDatabaseHas('posts', ['id' => $sharedPostId, 'user_id' => $owner->id]);

        // Sau khi chia sẻ, public endpoint xem được
        $this->getJson("/api/v1/trip-planner/public/{$itineraryId}")->assertOk();

        // Xóa lịch trình
        $this->deleteJson("/api/v1/trip-planner/itineraries/{$itineraryId}")->assertOk();
        $this->assertNull(TripItinerary::find($itineraryId));
    }

    public function test_ai_parse_generate_and_suggest_alternatives_flow(): void
    {
        config([
            'ai.enabled' => true,
            'ai.base_url' => 'http://ai-service.test:8001',
            'trip_planner.osrm_enabled' => false,
        ]);

        $user = $this->createUser('tourist', 'aigen');
        [$p1, $p2, $p3] = $this->seedSamplePois();

        Http::fake([
            'http://ai-service.test:8001/trip/parse' => Http::response([
                'province_slug' => 'lam-dong',
                'province_name' => 'Tỉnh Lâm Đồng',
                'hub_slug' => 'da-lat',
                'days_count' => 2,
                'travelers_count' => 2,
                'budget_vnd' => 5000000,
                'group_type' => 'couple',
                'pace' => 'relaxed',
                'vibe_tags' => ['cafe_chill', 'mountain_cloud'],
                'avoid_tags' => ['avoid_crowd'],
                'latency_breakdown_ms' => ['total_ms' => 42.5],
            ], 200),
            'http://ai-service.test:8001/trip/generate' => Http::response([
                'parsed' => [
                    'province_slug' => 'lam-dong',
                    'province_name' => 'Tỉnh Lâm Đồng',
                    'hub_slug' => 'da-lat',
                    'days_count' => 2,
                    'travelers_count' => 2,
                    'budget_vnd' => 5000000,
                    'group_type' => 'couple',
                    'pace' => 'relaxed',
                    'vibe_tags' => ['cafe_chill', 'mountain_cloud'],
                    'avoid_tags' => ['avoid_crowd'],
                ],
                'stay_anchor' => null,
                'days' => [[
                    'day_number' => 1,
                    'items' => [
                        [
                            'sort_order' => 1,
                            'time_slot' => 'morning',
                            'external_id' => $p1->external_id,
                            'name' => $p1->name,
                            'poi_category' => 'nature',
                            'lat' => $p1->lat,
                            'lng' => $p1->lng,
                            'start_time' => '08:00',
                            'duration_min' => 90,
                            'estimated_cost_vnd' => 0,
                            'price_source' => 'ai_estimated',
                            'ai_reason' => 'Hợp gu núi rừng săn mây',
                        ],
                        [
                            'sort_order' => 2,
                            'time_slot' => 'afternoon',
                            'external_id' => $p2->external_id,
                            'name' => $p2->name,
                            'poi_category' => 'cafe',
                            'lat' => $p2->lat,
                            'lng' => $p2->lng,
                            'start_time' => '14:00',
                            'duration_min' => 60,
                            'estimated_cost_vnd' => 65000,
                            'price_source' => 'ai_estimated',
                            'ai_reason' => 'Hợp gu cafe view đẹp',
                        ],
                    ],
                ]],
                'summary' => ['total_days' => 2, 'budget_compliant' => true],
                'latency_breakdown_ms' => ['ai1_nlu_ms' => 42.5, 'ai2_hub_retrieval_and_scoring_ms' => 11.2, 'ai3_toptw_optimizer_ms' => 6.8],
            ], 200),
            'http://ai-service.test:8001/trip/suggest-alternatives' => Http::response([
                'alternatives' => [[
                    'external_id' => $p3->external_id,
                    'name' => $p3->name,
                    'poi_category' => 'cafe',
                    'lat' => $p3->lat,
                    'lng' => $p3->lng,
                    'duration_min' => 60,
                    'estimated_cost_vnd' => 55000,
                    'price_source' => 'ai_estimated',
                    'detour_km' => 0.85,
                    'cost_diff_vnd' => -10000,
                    'ai2_score' => 4.82,
                ]],
                'latency_ms' => 9.4,
            ], 200),
        ]);

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/trip-planner/parse', [
            'text' => 'Đi Đà Lạt 2N1Đ 5tr 2 người thích săn mây cafe chill tránh đông',
        ])->assertOk()->assertJsonPath('data.province_slug', 'lam-dong');

        $genRes = $this->postJson('/api/v1/trip-planner/ai-generate', [
            'prompt' => 'Đi Đà Lạt 2N1Đ 5tr 2 người thích săn mây cafe chill tránh đông',
        ]);
        $genRes->assertCreated()
            ->assertJsonPath('data.saved', true)
            ->assertJsonPath('data.itinerary.origin_mode', 'ai_generated')
            ->assertJsonPath('data.itinerary.items.0.poi_id', $p1->id);

        $altRes = $this->postJson('/api/v1/trip-planner/suggest-alternatives', [
            'province_slug' => 'lam-dong',
            'hub_slug' => 'da-lat',
            'poi_category' => 'cafe',
            'time_slot' => 'afternoon',
            'current_lat' => $p2->lat,
            'current_lng' => $p2->lng,
            'exclude_external_ids' => [$p2->external_id],
        ]);
        $altRes->assertOk()
            ->assertJsonPath('data.source', 'ai_service')
            ->assertJsonPath('data.alternatives.0.poi_id', $p3->id);
    }

    public function test_artisan_pois_import_syncs_stb_services(): void
    {
        $svc = $this->createApprovedService();
        $exitCode = Artisan::call('pois:import-vietnam', ['--stb-only' => true]);
        $this->assertSame(0, $exitCode);

        $this->assertDatabaseHas('vietnam_pois', [
            'external_id' => 'stb:service:'.$svc->id,
            'source' => 'stb_service',
            'service_id' => $svc->id,
            'price_source' => 'official_stb',
        ]);
    }

    public function test_group_expenses_settlement_and_community_discover_clone(): void
    {
        config(['trip_planner.osrm_enabled' => false]);
        $owner = $this->createUser('tourist', 'exp_owner');
        $copier = $this->createUser('tourist', 'exp_copier');
        [$p1, $p2] = $this->seedSamplePois();

        Sanctum::actingAs($owner);
        $createRes = $this->postJson('/api/v1/trip-planner/itineraries', [
            'title' => 'Đà Lạt 2N1Đ Nhóm Bạn',
            'province_slug' => 'lam-dong',
            'start_date' => '2026-12-20',
            'end_date' => '2026-12-21',
            'travelers_count' => 3,
            'budget_vnd' => 3000000,
            'is_public' => true,
            'items' => [
                [
                    'day_number' => 1,
                    'sort_order' => 1,
                    'time_slot' => 'morning',
                    'poi_id' => $p1->id,
                    'custom_name' => $p1->name,
                    'lat' => $p1->lat,
                    'lng' => $p1->lng,
                    'poi_category' => 'nature',
                    'estimated_cost_vnd' => 0,
                ],
                [
                    'day_number' => 1,
                    'sort_order' => 2,
                    'time_slot' => 'afternoon',
                    'poi_id' => $p2->id,
                    'custom_name' => $p2->name,
                    'lat' => $p2->lat,
                    'lng' => $p2->lng,
                    'poi_category' => 'cafe',
                    'estimated_cost_vnd' => 65000,
                ],
            ],
        ]);
        $createRes->assertCreated()->assertJsonPath('data.days_count', 2);
        $itinId = (int) $createRes->json('data.id');

        // Ban đầu không tự động sinh thành viên (để người dùng tự thêm)
        $initExp = $this->getJson("/api/v1/trip-planner/itineraries/{$itinId}/expenses");
        $initExp->assertOk()->assertJsonCount(0, 'data.members');

        // Cập nhật thành viên & ghi 2 khoản chi nhóm (Việt trả 900k chia 3, Minh trả 300k chia 3 -> mỗi người 400k, Nam trả Việt 400k, Minh trả Việt 100k)
        $this->putJson("/api/v1/trip-planner/itineraries/{$itinId}/members", [
            'members' => ['Việt', 'Minh', 'Nam'],
        ])->assertOk();

        $this->postJson("/api/v1/trip-planner/itineraries/{$itinId}/expenses", [
            'title' => 'Ăn tối lẩu gà lá é',
            'category' => 'food',
            'amount_vnd' => 900000,
            'paid_by' => 'Việt',
            'split_type' => 'equal',
            'split_between' => ['Việt', 'Minh', 'Nam'],
        ])->assertCreated();

        $expRes = $this->postJson("/api/v1/trip-planner/itineraries/{$itinId}/expenses", [
            'title' => 'Tiền cafe sáng',
            'category' => 'transport',
            'amount_vnd' => 300000,
            'paid_by' => 'Minh',
            'split_type' => 'equal',
            'split_between' => ['Việt', 'Minh', 'Nam'],
        ]);
        $expRes->assertCreated()
            ->assertJsonPath('data.total_spent_vnd', 1200000)
            ->assertJsonPath('data.average_per_member_vnd', 400000)
            ->assertJsonCount(2, 'data.category_breakdown')
            ->assertJsonCount(2, 'data.member_breakdown');
        $settlements = $expRes->json('data.settlements');
        $this->assertCount(2, $settlements);
        $this->assertSame(500000, (int) collect($settlements)->sum('amount_vnd'));

        // Khám phá công khai & Sao chép (Clone) bởi người dùng khác
        $discRes = $this->getJson('/api/v1/trip-planner/discover?province_slug=lam-dong');
        $discRes->assertOk();
        $this->assertContains($itinId, collect($discRes->json('data'))->pluck('id')->all());

        Sanctum::actingAs($copier);
        $cloneRes = $this->postJson("/api/v1/trip-planner/itineraries/{$itinId}/clone", [
            'start_date' => '2026-12-25',
        ]);
        $cloneRes->assertCreated()
            ->assertJsonPath('data.cloned_from_id', $itinId)
            ->assertJsonPath('data.start_date', '2026-12-25');
        $this->assertDatabaseHas('trip_itineraries', ['id' => $itinId, 'clones_count' => 1]);
    }

    public function test_map_pins_and_bbox_strictly_filter_by_viewport(): void
    {
        [$p1] = $this->seedSamplePois(); // 3 điểm tại Đà Lạt (~11.94, 108.44)

        $dnPoi = VietnamPoi::create([
            'external_id' => 'osm_danang_dragon_bridge_test',
            'source' => 'osm',
            'name' => 'Cầu Rồng Test Viewport',
            'name_unaccent' => 'cau rong test viewport',
            'province_slug' => 'da-nang',
            'province_name' => 'Thành phố Đà Nẵng',
            'lat' => 16.0611,
            'lng' => 108.2275,
            'poi_category' => 'attraction',
            'estimated_cost_vnd' => 0,
            'popularity_score' => 999.0,
        ]);

        // 1. Khi xem vùng bản đồ Đà Nẵng -> toàn bộ tọa độ trả về đều nằm gọn trong bbox Đà Nẵng, không lẫn Đà Lạt
        $dnRes = $this->getJson('/api/v1/trip-planner/pois/map-pins?bbox=15.95,108.10,16.15,108.35&limit=50');
        $dnRes->assertOk();
        $dnItems = collect($dnRes->json('data'));
        $this->assertGreaterThanOrEqual(1, $dnItems->count());
        $this->assertTrue($dnItems->every(fn ($row) => $row['lat'] >= 15.95 && $row['lat'] <= 16.15 && $row['lng'] >= 108.10 && $row['lng'] <= 108.35));
        $this->assertNotContains($p1->external_id, $dnItems->pluck('external_id')->all());

        // 2. Khi chuyển sang vùng bản đồ Đà Lạt (truyền min_lat/max_lat rời) -> toàn bộ kết quả nằm gọn trong Đà Lạt, không lẫn Đà Nẵng
        $dlRes = $this->getJson('/api/v1/trip-planner/pois/search?min_lat=11.80&min_lng=108.30&max_lat=12.05&max_lng=108.60&per_page=30');
        $dlRes->assertOk();
        $dlItems = collect($dlRes->json('data'));
        $this->assertGreaterThanOrEqual(3, $dlItems->count());
        $this->assertTrue($dlItems->every(fn ($row) => $row['lat'] >= 11.80 && $row['lat'] <= 12.05 && $row['lng'] >= 108.30 && $row['lng'] <= 108.60));
        $this->assertNotContains($dnPoi->external_id, $dlItems->pluck('external_id')->all());
    }
}

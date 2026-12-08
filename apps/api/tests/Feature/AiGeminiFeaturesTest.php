<?php

namespace Tests\Feature;

use App\Events\AiProgressUpdated;
use App\Models\AiChatMessage;
use App\Models\AiChatSession;
use App\Models\BusinessType;
use App\Models\Category;
use App\Models\Location;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\ServiceMedia;
use App\Models\ServicePolicy;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AiGeminiFeaturesTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.gemini.api_key' => 'test-gemini-key',
            'services.gemini.model' => 'gemini-2.5-flash',
            'services.gemini.base_url' => 'https://generativelanguage.googleapis.com/v1beta',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function seedAiFixtures(): array
    {
        $tourist = User::create([
            'email' => 'tourist.ai.'.Str::random(6).'@example.com',
            'password' => bcrypt('password'),
            'role' => 'tourist',
            'status' => 'active',
        ]);

        $providerUser = User::create([
            'email' => 'provider.ai.'.Str::random(6).'@example.com',
            'password' => bcrypt('password'),
            'role' => 'provider',
            'status' => 'active',
        ]);

        $businessType = BusinessType::first() ?? BusinessType::create([
            'type' => 'Chỗ ở',
            'name' => 'Homestay AI Test',
            'slug' => 'homestay-ai-'.Str::random(5),
        ]);

        $provider = ProviderProfile::create([
            'user_id' => $providerUser->id,
            'business_type_id' => $businessType->id,
            'business_name' => 'Dalat Pine Stay',
            'representative_name' => 'Tran AI',
            'phone' => '0908887777',
            'address' => '10 Tran Hung Dao, Da Lat',
            'status' => 'approved',
        ]);

        $location = Location::create([
            'name' => 'Đà Lạt AI '.Str::random(4),
            'slug' => 'da-lat-ai-'.Str::random(5),
        ]);

        $category = Category::first() ?? Category::create([
            'name' => 'Homestay AI',
            'slug' => 'homestay-cat-'.Str::random(5),
        ]);

        $petPolicy = ServicePolicy::create([
            'name' => 'Cho phép thú cưng',
            'slug' => 'cho-phep-thu-cung-'.Str::random(5),
            'category' => 'rules',
            'rule_key' => 'pet_policy',
            'rule_config' => ['allow_pets' => true, 'has_surcharge' => false],
            'is_active' => true,
        ]);

        $homestay = Service::create([
            'provider_id' => $provider->id,
            'location_id' => $location->id,
            'category_id' => $category->id,
            'type' => 'homestay',
            'name' => 'Pine Hill Pet-Friendly Homestay',
            'slug' => 'pine-hill-homestay-'.Str::random(6),
            'base_price' => 950000,
            'address' => '10 Tran Hung Dao, Da Lat',
            'rating_avg' => 4.8,
            'amenities' => ['Wifi', 'Sân vườn', 'Cho phép thú cưng'],
            'status' => 'active',
        ]);
        $homestay->policies()->attach($petPolicy->id);

        ServiceMedia::create([
            'service_id' => $homestay->id,
            'url' => 'https://example.com/pine-hill.jpg',
            'type' => 'image',
            'is_cover' => true,
            'sort_order' => 0,
        ]);

        return compact('tourist', 'providerUser', 'provider', 'location', 'homestay');
    }

    public function test_ai_trip_planner_uses_function_calling_hydrates_real_services_and_persists_hybrid_memory(): void
    {
        Event::fake([AiProgressUpdated::class]);
        $f = $this->seedAiFixtures();
        $realId = $f['homestay']->id;
        $fakeHallucinatedId = 9999999;

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::sequence()
                // Round 1 of Turn 1: Gemini invokes search_services tool
                ->push([
                    'candidates' => [[
                        'content' => [
                            'role' => 'model',
                            'parts' => [[
                                'functionCall' => [
                                    'name' => 'search_services',
                                    'args' => [
                                        'location' => $f['location']->name,
                                        'type' => 'homestay',
                                        'allow_pets' => true,
                                        'max_price' => 1500000,
                                    ],
                                ],
                            ]],
                        ],
                    ]],
                    'usageMetadata' => ['promptTokenCount' => 420, 'candidatesTokenCount' => 35],
                ], 200)
                // Round 2 of Turn 1: Gemini returns structured JSON including 1 real ID + 1 hallucinated ID
                ->push([
                    'candidates' => [[
                        'content' => [
                            'role' => 'model',
                            'parts' => [[
                                'text' => json_encode([
                                    'session_title' => 'Đà Lạt 3N2Đ cùng thú cưng',
                                    'reply' => 'Mình đã tìm được Pine Hill Pet-Friendly Homestay phù hợp ngân sách và cho phép thú cưng.',
                                    'trip_state' => [
                                        'destination' => 'Đà Lạt',
                                        'days' => 3,
                                        'guests' => 2,
                                        'budget_vnd' => 5000000,
                                        'allow_pets' => true,
                                    ],
                                    'itinerary' => [[
                                        'day' => 1,
                                        'title' => 'Nhận phòng & dạo trung tâm',
                                        'items' => [[
                                            'time' => '14:00',
                                            'title' => 'Check-in Pine Hill Pet-Friendly Homestay',
                                            'detail' => 'Nghỉ ngơi cùng thú cưng tại sân vườn',
                                            'service_id' => $realId,
                                        ]],
                                    ]],
                                    'budget_breakdown' => [[
                                        'label' => 'Lưu trú 2 đêm',
                                        'amount_vnd' => 1900000,
                                    ]],
                                    'recommended_service_ids' => [$realId, $fakeHallucinatedId],
                                ], JSON_UNESCAPED_UNICODE),
                            ]],
                        ],
                    ]],
                    'usageMetadata' => ['promptTokenCount' => 580, 'candidatesTokenCount' => 240],
                ], 200)
                // Turn 2: Follow-up inherits trip_state without dumping DB
                ->push([
                    'candidates' => [[
                        'content' => [
                            'role' => 'model',
                            'parts' => [[
                                'text' => json_encode([
                                    'session_title' => 'Đà Lạt 3N2Đ cùng thú cưng',
                                    'reply' => 'Mình đã điều chỉnh ngân sách ăn uống gọn hơn mà vẫn giữ Pine Hill.',
                                    'trip_state' => [
                                        'budget_vnd' => 4500000,
                                    ],
                                    'itinerary' => [],
                                    'budget_breakdown' => [[
                                        'label' => 'Lưu trú 2 đêm',
                                        'amount_vnd' => 1900000,
                                    ]],
                                    'recommended_service_ids' => [$realId],
                                ], JSON_UNESCAPED_UNICODE),
                            ]],
                        ],
                    ]],
                    'usageMetadata' => ['promptTokenCount' => 510, 'candidatesTokenCount' => 130],
                ], 200),
        ]);

        Sanctum::actingAs($f['tourist']);

        // Turn 1
        $res1 = $this->postJson('/api/v1/tourist/ai/trip-planner', [
            'message' => 'Đi Đà Lạt 3 ngày 2 đêm cho 2 người, ngân sách 5 triệu, có mang thú cưng',
            'request_id' => 'req-trip-001',
        ]);

        $res1->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.request_id', 'req-trip-001')
            ->assertJsonPath('data.session.title', 'Đà Lạt 3N2Đ cùng thú cưng')
            ->assertJsonPath('data.session.trip_state.allow_pets', true)
            ->assertJsonPath('data.telemetry.tool_calls_count', 1)
            ->assertJsonPath('data.telemetry.prompt_tokens', 1000)
            ->assertJsonCount(1, 'data.message.recommended_services')
            ->assertJsonPath('data.message.recommended_services.0.id', $realId)
            ->assertJsonPath('data.message.recommended_services.0.cover_url', 'https://example.com/pine-hill.jpg');

        Event::assertDispatched(AiProgressUpdated::class, fn (AiProgressUpdated $e) => $e->feature === 'trip_planner' && $e->requestId === 'req-trip-001' && $e->stage === 'searching');
        Event::assertDispatched(AiProgressUpdated::class, fn (AiProgressUpdated $e) => $e->feature === 'trip_planner' && $e->requestId === 'req-trip-001' && $e->stage === 'completed');

        $sessionId = (int) $res1->json('data.session.id');

        // Turn 2 in same session: inherits destination/days/allow_pets while updating budget_vnd
        $res2 = $this->postJson('/api/v1/tourist/ai/trip-planner', [
            'session_id' => $sessionId,
            'message' => 'Giảm ngân sách xuống 4.5 triệu giúp mình',
        ]);

        $res2->assertOk()
            ->assertJsonPath('data.session.trip_state.destination', 'Đà Lạt')
            ->assertJsonPath('data.session.trip_state.budget_vnd', 4500000)
            ->assertJsonPath('data.session.trip_state.allow_pets', true);

        $this->assertSame(4, AiChatMessage::where('session_id', $sessionId)->count());

        // Session list, show & delete endpoints
        $this->getJson('/api/v1/tourist/ai/sessions')
            ->assertOk()
            ->assertJsonFragment(['id' => $sessionId]);

        $this->getJson("/api/v1/tourist/ai/sessions/{$sessionId}")
            ->assertOk()
            ->assertJsonCount(4, 'data.messages');

        $this->deleteJson("/api/v1/tourist/ai/sessions/{$sessionId}")
            ->assertOk();

        $this->assertNull(AiChatSession::find($sessionId));
    }

    public function test_provider_ai_tour_itinerary_generator_returns_valid_schedules_and_caches(): void
    {
        Event::fake([AiProgressUpdated::class]);
        $f = $this->seedAiFixtures();

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'role' => 'model',
                        'parts' => [[
                            'text' => json_encode([
                                'schedules' => [
                                    [
                                        'day_number' => 1,
                                        'title' => 'Đón khách & Săn mây Cầu Đất',
                                        'description' => 'Khởi hành sớm đón bình minh tại đồi chè.',
                                        'activities' => [
                                            [
                                                'time' => '05:30 - 07:30',
                                                'stop_name' => 'Đồi chè Cầu Đất',
                                                'description' => 'Săn mây và chụp ảnh bình minh',
                                            ],
                                            [
                                                'time' => '11:30 - 13:00',
                                                'stop_name' => 'Nhà hàng đặc sản địa phương',
                                                'description' => 'Dùng bữa trưa lẩu gà lá é',
                                            ],
                                        ],
                                    ],
                                    [
                                        'day_number' => 2,
                                        'title' => 'Khám phá thác & Chợ Đà Lạt',
                                        'description' => 'Trải nghiệm thiên nhiên và mua quà.',
                                        'activities' => [
                                            [
                                                'time' => '08:30 - 10:30',
                                                'stop_name' => 'Thác Datanla',
                                                'description' => 'Trải nghiệm máng trượt xuyên rừng',
                                            ],
                                        ],
                                    ],
                                ],
                            ], JSON_UNESCAPED_UNICODE),
                        ]],
                    ],
                ]],
                'usageMetadata' => ['promptTokenCount' => 310, 'candidatesTokenCount' => 410],
            ], 200),
        ]);

        Sanctum::actingAs($f['providerUser']);

        $payload = [
            'days' => 2,
            'tour_name' => 'Tour Săn Mây Đà Lạt 2N1Đ',
            'location_name' => 'Đà Lạt',
            'desired_stops' => 'Đồi chè Cầu Đất, Thác Datanla',
            'target_audience' => 'Nhóm bạn trẻ',
            'pace' => 'balanced',
            'request_id' => 'req-tour-001',
        ];

        $first = $this->postJson('/api/v1/provider/ai/generate-itinerary', $payload);
        $first->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.request_id', 'req-tour-001')
            ->assertJsonPath('data.from_cache', false)
            ->assertJsonCount(2, 'data.schedules')
            ->assertJsonPath('data.schedules.0.day_number', 1)
            ->assertJsonPath('data.schedules.0.activities.0', '05:30 - 07:30 — Đồi chè Cầu Đất: Săn mây và chụp ảnh bình minh')
            ->assertJsonPath('data.schedules.0.activities_structured.0.stop_name', 'Đồi chè Cầu Đất');

        Event::assertDispatched(AiProgressUpdated::class, fn (AiProgressUpdated $e) => $e->feature === 'tour_itinerary' && $e->requestId === 'req-tour-001' && $e->stage === 'composing');
        Event::assertDispatched(AiProgressUpdated::class, fn (AiProgressUpdated $e) => $e->feature === 'tour_itinerary' && $e->requestId === 'req-tour-001' && $e->stage === 'completed');

        // Second identical request should hit 10-min cache (0 extra Gemini HTTP calls!)
        $second = $this->postJson('/api/v1/provider/ai/generate-itinerary', $payload);
        $second->assertOk()
            ->assertJsonPath('data.from_cache', true);

        Http::assertSentCount(1);
    }
}

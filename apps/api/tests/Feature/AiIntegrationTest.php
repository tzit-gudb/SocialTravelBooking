<?php

namespace Tests\Feature;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Enums\UserRole;
use App\Jobs\AnalyzeReviewSentimentJob;
use App\Jobs\ModerateSocialContentJob;
use App\Models\Booking;
use App\Models\BusinessType;
use App\Models\Comment;
use App\Models\ContentReport;
use App\Models\Location;
use App\Models\Post;
use App\Models\ProviderProfile;
use App\Models\Review;
use App\Models\ReviewAspectSentiment;
use App\Models\Service;
use App\Models\ServiceAspectSummary;
use App\Models\User;
use App\Services\AiClientService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AiIntegrationTest extends TestCase
{
    use DatabaseTransactions;

    private function createUser(string $role = 'tourist', string $prefix = 'ai'): User
    {
        return User::create([
            'email' => $prefix.'_'.Str::random(6).'@example.com',
            'password' => Hash::make('Secret@123'),
            'role' => $role,
            'status' => 'active',
            'social_active' => false,
        ]);
    }

    private function createService(string $type = 'hotel'): Service
    {
        $providerUser = $this->createUser(UserRole::Provider->value, 'prov');
        $businessType = BusinessType::firstOrCreate(
            ['slug' => 'hotel'],
            ['type' => 'hotel', 'name' => 'Khách sạn', 'description' => 'Lưu trú']
        );
        $provider = ProviderProfile::create([
            'user_id' => $providerUser->id,
            'business_type_id' => $businessType->id,
            'business_name' => 'AI Test Resort '.Str::random(4),
            'business_email' => 'biz_'.Str::random(5).'@example.com',
            'business_phone' => '0901234567',
            'status' => ProviderStatus::Approved,
        ]);
        $location = Location::firstOrCreate(
            ['slug' => 'da-lat-ai-test'],
            ['name' => 'Đà Lạt', 'province' => 'Lâm Đồng', 'country' => 'Việt Nam']
        );

        return Service::create([
            'provider_id' => $provider->id,
            'location_id' => $location->id,
            'type' => $type,
            'name' => 'AI Service '.Str::random(5),
            'slug' => 'ai-service-'.strtolower(Str::random(8)),
            'description' => 'Dịch vụ kiểm thử AI.',
            'base_price' => 1500000,
            'currency' => 'VND',
            'status' => ServiceStatus::Active,
            'rating_avg' => 0,
            'reviews_count' => 0,
        ]);
    }

    private function createCompletedBooking(User $tourist, Service $service): Booking
    {
        return Booking::create([
            'booking_code' => 'STB-AI-'.strtoupper(Str::random(6)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $tourist->id,
            'service_id' => $service->id,
            'provider_id' => $service->provider_id,
            'status' => 'completed',
            'start_date' => now()->subDays(3)->toDateString(),
            'end_date' => now()->subDay()->toDateString(),
            'quantity' => 1,
            'duration_units' => 1,
            'unit_price' => 1500000,
            'subtotal' => 1500000,
            'total_amount' => 1500000,
            'deposit_rate' => 30,
            'deposit_amount' => 450000,
            'remaining_amount' => 1050000,
            'contact_name' => 'Du Khách AI',
            'contact_phone' => '0901234567',
            'contact_email' => $tourist->email,
        ]);
    }

    public function test_analyze_review_sentiment_job_scores_aspects_and_rebuilds_service_summary(): void
    {
        config(['ai.enabled' => true, 'ai.base_url' => 'http://ai-test.local']);

        $tourist = $this->createUser('tourist', 'rev');
        $service = $this->createService('hotel');
        $booking = $this->createCompletedBooking($tourist, $service);

        $review = Review::create([
            'booking_id' => $booking->id,
            'service_id' => $service->id,
            'user_id' => $tourist->id,
            'rating' => 5,
            'content' => 'Phòng sạch đẹp, nhân viên nhiệt tình nhưng giá hơi chát.',
            'aspect_comments' => [
                'FACILITIES_QUALITY' => 'Phòng sạch đẹp',
                'PRICES' => 'Giá hơi chát',
            ],
            'ai_status' => 'pending',
        ]);

        Http::fake([
            'http://ai-test.local/predict/moderation' => Http::response([
                'label' => 'CLEAN',
                'action' => 'APPROVE',
                'toxic_prob' => 0.04,
                'probs' => ['clean' => 0.96, 'offensive' => 0.02, 'hate' => 0.02],
                'context' => 'review',
                'latency_ms' => 12.1,
            ], 200),
            'http://ai-test.local/predict/absa' => Http::response([
                'service_type' => 'hotel',
                'clean_text' => 'Phòng sạch đẹp, nhân viên nhiệt tình nhưng giá hơi chát.',
                'overall_score' => 3.65,
                'aspects' => [
                    'FACILITIES_QUALITY' => [
                        'polarity' => 'positive',
                        'soft_score' => 4.88,
                        'confidence' => 0.94,
                        'prob_positive' => 0.94,
                        'prob_neutral' => 0.05,
                        'prob_negative' => 0.01,
                        'keywords' => ['Phòng', 'sạch', 'đẹp'],
                    ],
                    'PRICES' => [
                        'polarity' => 'negative',
                        'soft_score' => 1.12,
                        'confidence' => 0.95,
                        'prob_positive' => 0.01,
                        'prob_neutral' => 0.04,
                        'prob_negative' => 0.95,
                        'keywords' => ['giá', 'chát'],
                    ],
                ],
                'latency_ms' => 35.4,
            ], 200),
        ]);

        app()->call([new AnalyzeReviewSentimentJob($review->id), 'handle']);

        $review->refresh();
        $service->refresh();

        $this->assertSame('completed', $review->ai_status);
        $this->assertFalse((bool) $review->is_hidden);
        $this->assertEquals(3.0, (float) $review->ai_overall_score);
        $this->assertEquals(3.0, (float) $service->rating_avg);

        $this->assertSame(2, ReviewAspectSentiment::where('review_id', $review->id)->count());
        $facSummary = ServiceAspectSummary::where('service_id', $service->id)
            ->where('aspect', 'FACILITIES_QUALITY')
            ->firstOrFail();
        $this->assertSame(1, (int) $facSummary->mention_count);
        $this->assertEquals(4.88, (float) $facSummary->avg_score);
    }

    public function test_social_post_and_comment_inline_moderation_and_unlimited_images(): void
    {
        config(['ai.enabled' => true, 'ai.base_url' => 'http://ai-test.local']);

        $alice = $this->createUser('tourist', 'soc_ai');
        Sanctum::actingAs($alice);

        $this->postJson('/api/v1/social/profile', [
            'username' => 'alice_ai_'.strtolower(Str::random(5)),
            'display_name' => 'Alice AI Test',
        ])->assertCreated();

        Http::fake([
            'http://ai-test.local/predict/moderation' => Http::sequence()
                ->push([
                    'label' => 'CLEAN',
                    'action' => 'APPROVE',
                    'toxic_prob' => 0.02,
                    'probs' => ['clean' => 0.98, 'offensive' => 0.01, 'hate' => 0.01],
                    'context' => 'social',
                    'latency_ms' => 9.4,
                ], 200)
                ->push([
                    'label' => 'HATE',
                    'action' => 'AUTO_HIDE',
                    'toxic_prob' => 0.992,
                    'probs' => ['clean' => 0.008, 'offensive' => 0.03, 'hate' => 0.962],
                    'context' => 'social',
                    'latency_ms' => 11.2,
                ], 200)
                ->push([
                    'label' => 'HATE',
                    'action' => 'AUTO_HIDE',
                    'toxic_prob' => 0.985,
                    'probs' => ['clean' => 0.015, 'offensive' => 0.04, 'hate' => 0.945],
                    'context' => 'social',
                    'latency_ms' => 10.1,
                ], 200),
        ]);

        // 1. Clean post with 9 images (verifies >6 image limit removed)
        $nineImages = [];
        for ($i = 1; $i <= 9; $i++) {
            $nineImages[] = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?idx={$i}";
        }

        $cleanPostRes = $this->postJson('/api/v1/social/posts', [
            'content' => 'Bộ ảnh 9 tấm cực chill ở Đà Lạt #dalat',
            'media_urls' => $nineImages,
        ])->assertCreated()
            ->assertJsonPath('data.moderation.status', 'approved')
            ->assertJsonPath('data.moderation.action', 'APPROVE');

        $postId = (int) $cleanPostRes->json('data.id');
        $this->assertCount(9, $cleanPostRes->json('data.media'));
        $this->assertFalse((bool) Post::findOrFail($postId)->is_hidden);

        // 2. Toxic post -> AUTO_HIDE + ContentReport created
        $toxicPostRes = $this->postJson('/api/v1/social/posts', [
            'content' => 'Nội dung xúc phạm cực nặng cần bị chặn',
        ])->assertCreated()
            ->assertJsonPath('data.moderation.status', 'rejected')
            ->assertJsonPath('data.moderation.action', 'AUTO_HIDE');

        $toxicPostId = (int) $toxicPostRes->json('data.id');
        $this->assertTrue((bool) Post::findOrFail($toxicPostId)->is_hidden);
        $this->assertTrue(
            ContentReport::where('reportable_type', 'post')
                ->where('reportable_id', $toxicPostId)
                ->where('source', 'ai_moderation')
                ->exists()
        );

        // 3. Toxic comment -> AUTO_HIDE + ContentReport created
        $toxicCommentRes = $this->postJson("/api/v1/social/posts/{$postId}/comments", [
            'content' => 'Bình luận chửi bới xúc phạm',
        ])->assertCreated()
            ->assertJsonPath('data.moderation.status', 'rejected')
            ->assertJsonPath('data.moderation.action', 'AUTO_HIDE');

        $toxicComment = Comment::where('post_id', $postId)->latest('id')->firstOrFail();
        $this->assertTrue((bool) $toxicComment->is_hidden);
        $this->assertTrue(
            ContentReport::where('reportable_type', 'comment')
                ->where('reportable_id', $toxicComment->id)
                ->where('source', 'ai_moderation')
                ->exists()
        );
    }

    public function test_admin_can_list_and_resolve_ai_flagged_review_report(): void
    {
        $admin = $this->createUser('admin', 'adm_ai');
        $tourist = $this->createUser('tourist', 'tou_ai');
        $service = $this->createService('hotel');
        $booking = $this->createCompletedBooking($tourist, $service);

        $review = Review::create([
            'booking_id' => $booking->id,
            'service_id' => $service->id,
            'user_id' => $tourist->id,
            'rating' => 1,
            'content' => 'Đánh giá chứa từ ngữ kích động.',
            'ai_status' => 'completed',
            'is_hidden' => false,
        ]);

        $report = ContentReport::create([
            'reporter_id' => null,
            'source' => 'ai_moderation',
            'ai_label' => 'OFFENSIVE',
            'ai_toxic_prob' => 0.61,
            'reportable_type' => 'review',
            'reportable_id' => $review->id,
            'reason' => '[AI Tự động phát hiện] OFFENSIVE (61%)',
            'status' => 'pending',
        ]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/reports?type=review&status=pending')
            ->assertOk()
            ->assertJsonPath('data.0.id', $report->id)
            ->assertJsonPath('data.0.source', 'ai_moderation')
            ->assertJsonPath('data.0.ai_label', 'OFFENSIVE')
            ->assertJsonPath('data.0.reporter.name', 'AI Tự động kiểm duyệt');

        $this->postJson("/api/v1/admin/reports/{$report->id}/resolve", [
            'action' => 'hide',
            'resolution_note' => 'Xác nhận vi phạm tiêu chuẩn đánh giá.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'resolved_hidden')
            ->assertJsonPath('data.target.is_hidden', true);

        $this->assertTrue((bool) $review->fresh()->is_hidden);
    }

    public function test_moderate_social_content_job_fallback_hides_toxic_post(): void
    {
        config(['ai.enabled' => true, 'ai.base_url' => 'http://ai-test.local']);

        $alice = $this->createUser('tourist', 'job_ai');
        $post = Post::create([
            'user_id' => $alice->id,
            'content' => 'Nội dung kích động chờ job quét.',
            'visibility' => 'public',
            'is_hidden' => false,
        ]);

        Http::fake([
            'http://ai-test.local/predict/moderation' => Http::response([
                'label' => 'HATE',
                'action' => 'AUTO_HIDE',
                'toxic_prob' => 0.96,
                'probs' => ['clean' => 0.04, 'offensive' => 0.05, 'hate' => 0.91],
                'context' => 'social',
                'latency_ms' => 10.5,
            ], 200),
        ]);

        (new ModerateSocialContentJob('post', $post->id))->handle(
            app(AiClientService::class)
        );

        $this->assertTrue((bool) $post->fresh()->is_hidden);
        $this->assertTrue(
            ContentReport::where('reportable_type', 'post')
                ->where('reportable_id', $post->id)
                ->where('source', 'ai_moderation')
                ->where('ai_label', 'HATE')
                ->exists()
        );
    }
}

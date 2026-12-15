<?php

namespace Tests\Feature;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Enums\UserRole;
use App\Models\BusinessType;
use App\Models\ContentReport;
use App\Models\Coupon;
use App\Models\Location;
use App\Models\Post;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\SystemNotification;
use App\Models\TripItinerary;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ModerationAndChatFlowTest extends TestCase
{
    use DatabaseTransactions;

    private function createUser(string $role = 'tourist', string $prefix = 'mc'): User
    {
        return User::create([
            'email' => $prefix.'_'.Str::random(6).'@example.com',
            'password' => Hash::make('Secret@123'),
            'role' => $role,
            'status' => 'active',
            'social_active' => false,
        ]);
    }

    private function initSocialProfile(User $user, string $displayName): void
    {
        Sanctum::actingAs($user);
        $this->postJson('/api/v1/social/profile', [
            'username' => 'u_'.strtolower(Str::random(8)),
            'display_name' => $displayName,
        ])->assertCreated();
    }

    private function createProviderAndService(): array
    {
        $providerUser = $this->createUser(UserRole::Provider->value, 'prov_chat');
        $bt = BusinessType::firstOrCreate(
            ['slug' => 'hotel'],
            ['type' => 'hotel', 'name' => 'Khách sạn', 'description' => 'Lưu trú']
        );
        $provider = ProviderProfile::create([
            'user_id' => $providerUser->id,
            'business_type_id' => $bt->id,
            'business_name' => 'Biển Xanh Resort '.Str::random(4),
            'phone' => '0909998877',
            'address' => 'Đà Nẵng',
            'status' => ProviderStatus::Approved,
        ]);
        $location = Location::firstOrCreate(
            ['slug' => 'da-nang-chat-test'],
            ['name' => 'Đà Nẵng', 'province' => 'Đà Nẵng', 'country' => 'Việt Nam']
        );
        $service = Service::create([
            'provider_id' => $provider->id,
            'location_id' => $location->id,
            'type' => 'hotel',
            'name' => 'Biển Xanh Luxury '.Str::random(4),
            'slug' => 'bien-xanh-'.strtolower(Str::random(8)),
            'description' => 'Khách sạn thử nghiệm chat.',
            'base_price' => 1200000,
            'currency' => 'VND',
            'status' => ServiceStatus::Active,
        ]);

        return [$providerUser, $provider, $service];
    }

    public function test_ai_auto_hide_creates_pending_report_and_admin_dismiss_restores_post(): void
    {
        config(['ai.enabled' => true, 'ai.base_url' => 'http://ai-test.local']);

        $author = $this->createUser('tourist', 'ai_author');
        $admin = $this->createUser('admin', 'ai_admin');
        $this->initSocialProfile($author, 'Tác giả AI');

        Http::fake([
            'http://ai-test.local/predict/moderation' => Http::response([
                'label' => 'HATE',
                'action' => 'AUTO_HIDE',
                'toxic_prob' => 0.94,
                'probs' => ['clean' => 0.06, 'offensive' => 0.04, 'hate' => 0.90],
                'context' => 'social',
                'latency_ms' => 10.2,
            ], 200),
        ]);

        $res = $this->postJson('/api/v1/social/posts', [
            'content' => 'Nội dung bị AI nhận nhầm là tiêu cực',
        ])->assertCreated()
            ->assertJsonPath('data.moderation.action', 'AUTO_HIDE');

        $postId = (int) $res->json('data.id');
        $this->assertTrue((bool) Post::findOrFail($postId)->is_hidden);

        $report = ContentReport::where('reportable_type', 'post')
            ->where('reportable_id', $postId)
            ->where('source', 'ai_moderation')
            ->firstOrFail();

        // Must be in pending queue for Admin!
        $this->assertSame('pending', $report->status);

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/reports?status=pending&source=ai_moderation')
            ->assertOk()
            ->assertJsonFragment(['id' => $report->id, 'source' => 'ai_moderation']);

        // Admin dismisses -> restores visibility + sends notification to author
        $this->postJson("/api/v1/admin/reports/{$report->id}/resolve", [
            'action' => 'dismiss',
            'resolution_note' => 'AI nhận nhầm, khôi phục bài viết.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'dismissed')
            ->assertJsonPath('data.target.is_hidden', false);

        $this->assertFalse((bool) Post::findOrFail($postId)->is_hidden);
        $this->assertTrue(
            SystemNotification::where('user_id', $author->id)
                ->where('category', 'moderation')
                ->where('type', 'content_moderated')
                ->exists()
        );
    }

    public function test_user_can_report_post_and_comment_and_admin_can_hide_and_ban(): void
    {
        config(['ai.enabled' => false]);

        $author = $this->createUser('tourist', 'bad_user');
        $reporter = $this->createUser('tourist', 'good_user');
        $admin = $this->createUser('admin', 'mod_admin');

        $this->initSocialProfile($author, 'Người vi phạm');
        $postRes = $this->postJson('/api/v1/social/posts', [
            'content' => 'Bài viết quảng cáo lừa đảo du lịch',
        ])->assertCreated();
        $postId = (int) $postRes->json('data.id');

        // Self-report blocked
        $this->postJson('/api/v1/social/reports', [
            'reportable_type' => 'post',
            'reportable_id' => $postId,
            'category' => 'spam',
        ])->assertStatus(422);

        // Reporter submits report
        $this->initSocialProfile($reporter, 'Người tố cáo');
        $reportRes = $this->postJson('/api/v1/social/reports', [
            'reportable_type' => 'post',
            'reportable_id' => $postId,
            'category' => 'misinformation',
            'details' => 'Thông tin tour giả mạo.',
        ])->assertCreated();

        $reportId = (int) $reportRes->json('data.id');

        // Duplicate pending report blocked
        $this->postJson('/api/v1/social/reports', [
            'reportable_type' => 'post',
            'reportable_id' => $postId,
            'category' => 'spam',
        ])->assertStatus(422);

        // Admin sees user report & resolves with hide_and_ban
        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/reports?status=pending&source=user')
            ->assertOk()
            ->assertJsonFragment(['id' => $reportId, 'source' => 'user']);

        $this->postJson("/api/v1/admin/reports/{$reportId}/resolve", [
            'action' => 'hide_and_ban',
            'resolution_note' => 'Vi phạm lừa đảo nghiêm trọng.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'resolved_hidden')
            ->assertJsonPath('data.target.is_hidden', true);

        $this->assertTrue((bool) Post::findOrFail($postId)->is_hidden);
        $this->assertSame('banned', $author->fresh()->status);

        $this->assertTrue(
            SystemNotification::where('user_id', $reporter->id)
                ->where('type', 'report_resolved')
                ->exists()
        );
    }

    public function test_social_user_profile_posts_and_shared_itineraries(): void
    {
        config(['ai.enabled' => false]);

        $alice = $this->createUser('tourist', 'alice_prof');
        $bob = $this->createUser('tourist', 'bob_view');

        $this->initSocialProfile($alice, 'Alice Du Lịch');
        $this->postJson('/api/v1/social/posts', [
            'content' => 'Review Đà Nẵng siêu đẹp #danang',
        ])->assertCreated();

        TripItinerary::create([
            'user_id' => $alice->id,
            'title' => 'Đà Nẵng 3N2Đ cực chill',
            'province_slug' => 'da-nang',
            'province_name' => 'Đà Nẵng',
            'days_count' => 3,
            'travelers_count' => 2,
            'is_public' => true,
        ]);

        $this->initSocialProfile($bob, 'Bob Xem Hồ Sơ');
        $this->getJson("/api/v1/social/users/{$alice->id}/posts")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson("/api/v1/social/users/{$alice->id}/itineraries")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Đà Nẵng 3N2Đ cực chill');
    }

    public function test_coupon_grant_creates_system_notification_and_mark_read_flow(): void
    {
        $admin = $this->createUser('admin', 'adm_cp');
        $tourist = $this->createUser('tourist', 'tou_cp');

        $coupon = Coupon::create([
            'code' => 'DEFENSE'.strtoupper(Str::random(4)),
            'visibility' => 'private',
            'type' => 'percent',
            'discount_value' => 15,
            'per_user_limit' => 1,
            'used_count' => 0,
            'created_by' => $admin->id,
        ]);

        Sanctum::actingAs($admin);
        $this->postJson("/api/v1/admin/coupons/{$coupon->id}/grant", [
            'user_ids' => [$tourist->id],
            'note' => 'Quà tri ân khách hàng thân thiết',
        ])->assertOk();

        Sanctum::actingAs($tourist);
        $listRes = $this->getJson('/api/v1/tourist/notifications?category=coupon')
            ->assertOk()
            ->assertJsonPath('unread_count', 1);

        $notifId = (int) $listRes->json('data.0.id');
        $this->postJson("/api/v1/tourist/notifications/{$notifId}/read")
            ->assertOk()
            ->assertJsonPath('data.unread_count', 0);
    }

    public function test_two_way_tourist_provider_chat_and_unread_badges(): void
    {
        $tourist = $this->createUser('tourist', 'tou_chat');
        [$providerUser, $provider, $service] = $this->createProviderAndService();

        // 1. Tourist opens conversation from ServiceDetailScreen & sends message
        Sanctum::actingAs($tourist);
        $openRes = $this->postJson('/api/v1/tourist/conversations', [
            'provider_id' => $provider->id,
            'service_id' => $service->id,
        ])->assertCreated()
            ->assertJsonPath('data.provider.id', $provider->id)
            ->assertJsonPath('data.service.id', $service->id);

        $convId = (int) $openRes->json('data.id');

        $this->postJson("/api/v1/tourist/conversations/{$convId}/messages", [
            'content' => 'Chào khách sạn, cuối tuần này còn phòng hướng biển không ạ?',
            'service_id' => $service->id,
        ])->assertCreated()
            ->assertJsonPath('data.provider_unread_total', 1);

        // 2. Provider sees unread badge & conversation in inbox
        Sanctum::actingAs($providerUser);
        $this->getJson('/api/v1/provider/badges')
            ->assertOk()
            ->assertJsonPath('data.unread_messages', 1);

        $this->getJson('/api/v1/provider/conversations')
            ->assertOk()
            ->assertJsonPath('unread_total', 1)
            ->assertJsonPath('data.0.id', $convId);

        // Opening messages clears provider unread count
        $this->getJson("/api/v1/provider/conversations/{$convId}/messages")
            ->assertOk()
            ->assertJsonCount(1, 'data.messages');

        // Provider replies
        $this->postJson("/api/v1/provider/conversations/{$convId}/messages", [
            'content' => 'Dạ cuối tuần này bên mình còn 2 phòng view biển ạ!',
        ])->assertCreated()
            ->assertJsonPath('data.tourist_unread_total', 1);

        // 3. Tourist sees 1 unread message & full 2-message history
        Sanctum::actingAs($tourist);
        $this->getJson('/api/v1/tourist/conversations')
            ->assertOk()
            ->assertJsonPath('unread_total', 1);

        $this->getJson("/api/v1/tourist/conversations/{$convId}/messages")
            ->assertOk()
            ->assertJsonCount(2, 'data.messages');

        $this->getJson('/api/v1/tourist/conversations')
            ->assertOk()
            ->assertJsonPath('unread_total', 0);
    }
}

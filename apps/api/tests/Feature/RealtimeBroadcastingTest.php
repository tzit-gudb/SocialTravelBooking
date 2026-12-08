<?php

namespace Tests\Feature;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Events\BookingUpdated;
use App\Events\ContentReportCreated;
use App\Events\CouponGranted;
use App\Events\KycStatusUpdated;
use App\Events\PostInteractionUpdated;
use App\Events\ServiceAvailabilityUpdated;
use App\Events\ServiceModerationUpdated;
use App\Events\SocialNotificationCreated;
use App\Events\WalletBalanceUpdated;
use App\Models\Booking;
use App\Models\ContentReport;
use App\Models\Coupon;
use App\Models\Post;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\SocialProfile;
use App\Models\User;
use App\Services\EscrowService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class RealtimeBroadcastingTest extends TestCase
{
    protected User $adminUser;

    protected string $adminToken;

    protected User $providerUser;

    protected string $providerToken;

    protected ProviderProfile $providerProfile;

    protected User $touristUser;

    protected string $touristToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);

        $this->adminUser = User::where('email', 'admin@gmail.com')->firstOrFail();
        $this->adminToken = $this->adminUser->createToken('rt-admin')->plainTextToken;

        $this->providerUser = User::where('role', 'provider')->firstOrFail();
        $this->providerToken = $this->providerUser->createToken('rt-provider')->plainTextToken;
        $this->providerProfile = ProviderProfile::where('user_id', $this->providerUser->id)->firstOrFail();
        $this->providerProfile->update(['status' => ProviderStatus::Approved->value]);

        $this->touristUser = User::where('email', 'tranhoangviet@gmail.com')->firstOrFail();
        $this->touristToken = $this->touristUser->createToken('rt-tourist')->plainTextToken;
    }

    public function test_private_channel_authorization_enforces_roles_and_ownership(): void
    {
        // Đảm bảo broadcast driver ở chế độ reverb và nạp lại routes/channels.php vào ReverbBroadcaster
        config(['broadcasting.default' => 'reverb']);
        Broadcast::purge();
        require base_path('routes/channels.php');

        // 1. Chưa đăng nhập -> 401
        $this->postJson('/api/v1/broadcasting/auth', [
            'socket_id' => '1234.5678',
            'channel_name' => 'private-admin.operations',
        ])->assertStatus(401);

        // 2. Tourist cố vào kênh private-admin.operations -> 403
        $this->withHeader('Authorization', 'Bearer '.$this->touristToken)
            ->postJson('/api/v1/broadcasting/auth', [
                'socket_id' => '1234.5678',
                'channel_name' => 'private-admin.operations',
            ])->assertStatus(403);

        // 3. Admin vào private-admin.operations -> 200 kèm chữ ký auth
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/broadcasting/auth', [
                'socket_id' => '1234.5678',
                'channel_name' => 'private-admin.operations',
            ])->assertOk()->assertJsonStructure(['auth']);

        // 4. Provider chính chủ vào private-provider.{id} -> 200; Tourist vào -> 403
        $this->withHeader('Authorization', 'Bearer '.$this->providerToken)
            ->postJson('/api/v1/broadcasting/auth', [
                'socket_id' => '1234.5678',
                'channel_name' => "private-provider.{$this->providerProfile->id}",
            ])->assertOk()->assertJsonStructure(['auth']);

        $this->withHeader('Authorization', 'Bearer '.$this->touristToken)
            ->postJson('/api/v1/broadcasting/auth', [
                'socket_id' => '1234.5678',
                'channel_name' => "private-provider.{$this->providerProfile->id}",
            ])->assertStatus(403);

        // 5. User vào kênh của chính mình -> 200; vào kênh user khác -> 403
        $this->withHeader('Authorization', 'Bearer '.$this->touristToken)
            ->postJson('/api/v1/broadcasting/auth', [
                'socket_id' => '1234.5678',
                'channel_name' => "private-user.{$this->touristUser->id}",
            ])->assertOk()->assertJsonStructure(['auth']);

        $this->withHeader('Authorization', 'Bearer '.$this->touristToken)
            ->postJson('/api/v1/broadcasting/auth', [
                'socket_id' => '1234.5678',
                'channel_name' => "private-user.{$this->adminUser->id}",
            ])->assertStatus(403);
    }

    public function test_realtime_events_dispatch_across_kyc_service_report_coupon_wallet_and_social(): void
    {
        Event::fake([
            KycStatusUpdated::class,
            ServiceModerationUpdated::class,
            ContentReportCreated::class,
            CouponGranted::class,
            WalletBalanceUpdated::class,
            SocialNotificationCreated::class,
            PostInteractionUpdated::class,
            BookingUpdated::class,
            ServiceAvailabilityUpdated::class,
        ]);

        // 1. Admin duyệt KYC -> KycStatusUpdated trên PrivateChannel
        $this->providerProfile->update(['status' => ProviderStatus::Pending->value]);
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson("/api/v1/admin/kyc/providers/{$this->providerProfile->id}/approve")
            ->assertOk();

        Event::assertDispatched(KycStatusUpdated::class, function (KycStatusUpdated $e) {
            $channels = $e->broadcastOn();

            return $e->action === 'approved'
                && $e->providerId === $this->providerProfile->id
                && $channels[0] instanceof PrivateChannel;
        });

        // 2. Service gửi duyệt & Admin duyệt -> ServiceModerationUpdated
        $service = Service::create([
            'provider_id' => $this->providerProfile->id,
            'name' => 'Tour Realtime Test '.uniqid(),
            'slug' => 'tour-realtime-test-'.uniqid(),
            'type' => 'tour',
            'status' => ServiceStatus::PendingReview->value,
            'base_price' => 900000,
            'price_unit' => 'người',
            'address' => 'Đà Nẵng',
        ]);

        Event::assertDispatched(ServiceModerationUpdated::class, fn (ServiceModerationUpdated $e) => $e->action === 'submitted' && $e->serviceId === $service->id);

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson("/api/v1/admin/services/{$service->id}/approve")
            ->assertOk();

        Event::assertDispatched(ServiceModerationUpdated::class, fn (ServiceModerationUpdated $e) => $e->action === 'approved' && $e->serviceId === $service->id);

        // 3. Tạo ContentReport -> ContentReportCreated
        $post = Post::create([
            'user_id' => $this->touristUser->id,
            'content' => 'Bài viết kiểm thử realtime',
            'visibility' => 'public',
            'is_hidden' => false,
        ]);

        ContentReport::create([
            'reporter_id' => $this->providerUser->id,
            'reportable_type' => 'post',
            'reportable_id' => $post->id,
            'reason' => 'Spam quảng cáo',
            'status' => 'pending',
        ]);

        Event::assertDispatched(ContentReportCreated::class, fn (ContentReportCreated $e) => $e->targetId === $post->id);

        // 4. Admin tặng Coupon -> CouponGranted
        $coupon = Coupon::create([
            'code' => 'RTGIFT'.strtoupper(Str::random(4)),
            'visibility' => 'private',
            'type' => 'percent',
            'discount_value' => 15,
            'used_count' => 0,
            'created_by' => $this->adminUser->id,
        ]);

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson("/api/v1/admin/coupons/{$coupon->id}/grant", [
                'user_ids' => [$this->touristUser->id],
                'note' => 'Tặng mã tri ân',
            ])->assertOk();

        Event::assertDispatched(CouponGranted::class, fn (CouponGranted $e) => $e->userId === $this->touristUser->id && $e->code === $coupon->code);

        // 5. Escrow giải ngân ví -> WalletBalanceUpdated
        $booking = Booking::create([
            'booking_code' => 'STBRT'.strtoupper(substr(uniqid(), -6)),
            'qr_checkin_token' => bin2hex(random_bytes(16)),
            'user_id' => $this->touristUser->id,
            'service_id' => $service->id,
            'provider_id' => $this->providerProfile->id,
            'start_date' => now()->addDays(2)->toDateString(),
            'quantity' => 1,
            'duration_units' => 1,
            'unit_price' => 900000,
            'subtotal' => 900000,
            'promotion_discount_amount' => 0,
            'coupon_discount_amount' => 0,
            'total_amount' => 900000,
            'deposit_rate' => 30,
            'deposit_amount' => 270000,
            'remaining_amount' => 630000,
            'status' => 'confirmed',
            'contact_name' => 'Realtime Guest',
            'contact_phone' => '0901112223',
        ]);

        app(EscrowService::class)->confirmCheckInByTourist($this->touristUser, $booking);

        Event::assertDispatched(WalletBalanceUpdated::class, fn (WalletBalanceUpdated $e) => $e->providerId === $this->providerProfile->id && $e->delta === 270000.0);
        Event::assertDispatched(BookingUpdated::class, function (BookingUpdated $e) {
            return collect($e->broadcastOn())->contains(fn ($ch) => $ch instanceof PrivateChannel && $ch->name === 'private-admin.operations');
        });

        // 6. Social Like -> SocialNotificationCreated + PostInteractionUpdated
        $liker = User::create([
            'email' => 'rt_liker_'.Str::random(5).'@example.com',
            'password' => Hash::make('Secret@123'),
            'role' => 'tourist',
            'status' => 'active',
            'social_active' => true,
        ]);
        SocialProfile::create([
            'user_id' => $liker->id,
            'username' => 'rt_liker_'.strtolower(Str::random(5)),
            'display_name' => 'RT Liker',
        ]);
        $likerToken = $liker->createToken('rt-liker')->plainTextToken;

        $this->withHeader('Authorization', 'Bearer '.$likerToken)
            ->postJson("/api/v1/social/posts/{$post->id}/like")
            ->assertOk();

        Event::assertDispatched(SocialNotificationCreated::class, fn (SocialNotificationCreated $e) => $e->userId === $this->touristUser->id && $e->type === 'like_post');
        Event::assertDispatched(PostInteractionUpdated::class, fn (PostInteractionUpdated $e) => $e->postId === $post->id && $e->action === 'like');
    }
}

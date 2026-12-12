<?php

namespace Tests\Feature;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Enums\UserRole;
use App\Mail\BookingCancelledMail;
use App\Mail\BookingConfirmedTicketMail;
use App\Mail\PostTripReviewPromptMail;
use App\Mail\ProviderOperationalMail;
use App\Mail\ProviderWeeklyDigestMail;
use App\Mail\TripReminderMail;
use App\Models\Booking;
use App\Models\BusinessType;
use App\Models\ContentReport;
use App\Models\HolidayCampaign;
use App\Models\Location;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\ProviderProfile;
use App\Models\Review;
use App\Models\Service;
use App\Models\ServicePromotion;
use App\Models\SocialProfile;
use App\Models\Tag;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WithdrawalRequest;
use App\Services\AppCacheService;
use App\Services\TransactionalMailService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProviderDashboardAndBadgesTest extends TestCase
{
    use DatabaseTransactions;

    private function createUser(string $role, string $prefix): User
    {
        return User::create([
            'email' => $prefix.'_'.Str::random(6).'@example.com',
            'password' => Hash::make('Secret@123'),
            'role' => $role,
            'status' => 'active',
        ]);
    }

    /**
     * @return array{providerUser: User, provider: ProviderProfile, location: Location, service: Service}
     */
    private function createProviderWithService(string $prefix = 'prov'): array
    {
        $providerUser = $this->createUser(UserRole::Provider->value, $prefix);
        $bt = BusinessType::firstOrCreate(
            ['slug' => 'hotel'],
            ['type' => 'hotel', 'name' => 'Khách sạn', 'description' => 'Lưu trú']
        );
        $provider = ProviderProfile::create([
            'user_id' => $providerUser->id,
            'business_type_id' => $bt->id,
            'business_name' => 'Dashboard Resort '.Str::random(4),
            'business_email' => 'biz_'.Str::random(5).'@example.com',
            'business_phone' => '0901234567',
            'status' => ProviderStatus::Approved->value,
        ]);
        Wallet::firstOrCreate(
            ['user_id' => $providerUser->id],
            ['balance' => 3500000, 'locked_balance' => 500000, 'currency' => 'VND']
        );
        $location = Location::firstOrCreate(
            ['slug' => 'da-nang-dash-test'],
            ['name' => 'Đà Nẵng', 'province' => 'Đà Nẵng', 'country' => 'Việt Nam']
        );
        $service = Service::create([
            'provider_id' => $provider->id,
            'location_id' => $location->id,
            'type' => 'hotel',
            'name' => 'Resort Biển Xanh '.Str::random(4),
            'slug' => 'resort-bien-xanh-'.strtolower(Str::random(6)),
            'description' => 'Dịch vụ kiểm thử dashboard.',
            'base_price' => 2000000,
            'currency' => 'VND',
            'status' => ServiceStatus::Active->value,
        ]);

        return compact('providerUser', 'provider', 'location', 'service');
    }

    public function test_provider_dashboard_and_chart_return_provider_scoped_kpis_and_series(): void
    {
        AppCacheService::invalidateProviderDashboard();

        $fixture = $this->createProviderWithService('p1');
        $other = $this->createProviderWithService('p2');
        $tourist = $this->createUser(UserRole::Tourist->value, 'tou');

        $booking = Booking::create([
            'booking_code' => 'STB-PD-'.strtoupper(Str::random(5)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $tourist->id,
            'service_id' => $fixture['service']->id,
            'provider_id' => $fixture['provider']->id,
            'status' => 'confirmed',
            'start_date' => now()->addDays(2)->toDateString(),
            'end_date' => now()->addDays(3)->toDateString(),
            'quantity' => 2,
            'duration_units' => 1,
            'unit_price' => 2000000,
            'subtotal' => 4000000,
            'total_amount' => 4000000,
            'deposit_rate' => 30,
            'deposit_amount' => 1200000,
            'remaining_amount' => 2800000,
            'contact_name' => 'Khách Dashboard',
            'contact_phone' => '0909888777',
            'contact_email' => $tourist->email,
        ]);

        // Another provider's booking must NOT leak into p1's dashboard
        Booking::create([
            'booking_code' => 'STB-P2-'.strtoupper(Str::random(5)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $tourist->id,
            'service_id' => $other['service']->id,
            'provider_id' => $other['provider']->id,
            'status' => 'completed',
            'start_date' => now()->subDays(2)->toDateString(),
            'end_date' => now()->subDay()->toDateString(),
            'quantity' => 1,
            'duration_units' => 1,
            'unit_price' => 9999000,
            'subtotal' => 9999000,
            'total_amount' => 9999000,
            'deposit_rate' => 30,
            'deposit_amount' => 3000000,
            'remaining_amount' => 6999000,
            'contact_name' => 'Khách Khác',
            'contact_phone' => '0909111222',
            'contact_email' => $tourist->email,
        ]);

        Review::create([
            'booking_id' => $booking->id,
            'service_id' => $fixture['service']->id,
            'user_id' => $tourist->id,
            'rating' => 5,
            'content' => 'Dịch vụ rất tốt!',
            'ai_overall_score' => 4.8,
            'is_hidden' => false,
        ]);

        Sanctum::actingAs($fixture['providerUser']);

        $res = $this->getJson('/api/v1/provider/dashboard')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.kpis.total_revenue', 4000000)
            ->assertJsonPath('data.kpis.total_bookings_count', 1)
            ->assertJsonPath('data.kpis.actionable_bookings_count', 1)
            ->assertJsonPath('data.kpis.active_services_count', 1)
            ->assertJsonPath('data.kpis.wallet_available_balance', 3500000)
            ->assertJsonPath('data.kpis.unreplied_reviews_count', 1)
            ->assertJsonPath('data.service_breakdown.hotel', 1);

        $this->assertCount(1, $res->json('data.recent_bookings'));
        $this->assertCount(1, $res->json('data.recent_unreplied_reviews'));

        $this->getJson('/api/v1/provider/dashboard/chart?metric=revenue&period=7d')
            ->assertOk()
            ->assertJsonPath('data.metric', 'revenue')
            ->assertJsonPath('data.period', '7d')
            ->assertJsonPath('data.total', 4000000);
    }

    public function test_admin_and_provider_badges_return_accurate_counts(): void
    {
        AppCacheService::invalidateAdminDashboard();
        AppCacheService::invalidateProviderDashboard();

        $admin = $this->createUser(UserRole::Admin->value, 'adm_badge');
        $fixture = $this->createProviderWithService('pb');
        $tourist = $this->createUser(UserRole::Tourist->value, 'tb');

        Service::create([
            'provider_id' => $fixture['provider']->id,
            'location_id' => $fixture['location']->id,
            'type' => 'tour',
            'name' => 'Tour Chờ Duyệt',
            'slug' => 'tour-cho-duyet-'.strtolower(Str::random(6)),
            'description' => 'Mô tả',
            'base_price' => 500000,
            'currency' => 'VND',
            'status' => ServiceStatus::PendingReview->value,
        ]);

        $wallet = Wallet::where('user_id', $fixture['providerUser']->id)->firstOrFail();
        WithdrawalRequest::create([
            'request_code' => 'WD-'.strtoupper(Str::random(6)),
            'provider_id' => $fixture['provider']->id,
            'user_id' => $fixture['providerUser']->id,
            'wallet_id' => $wallet->id,
            'bank_code' => 'VCB',
            'bank_name' => 'Vietcombank',
            'account_number' => '0123456789',
            'account_holder' => 'NGUYEN VAN A',
            'amount' => 500000,
            'status' => 'paid',
        ]);

        ContentReport::create([
            'reporter_id' => $tourist->id,
            'reportable_type' => 'post',
            'reportable_id' => 999999,
            'reason' => 'Spam test',
            'status' => 'pending',
        ]);

        Sanctum::actingAs($fixture['providerUser']);
        $this->getJson('/api/v1/provider/badges')
            ->assertOk()
            ->assertJsonPath('data.total_services', 2)
            ->assertJsonPath('data.pending_services', 1)
            ->assertJsonPath('data.paid_withdrawals', 1);

        Sanctum::actingAs($admin);
        $adminRes = $this->getJson('/api/v1/admin/badges')->assertOk();
        $this->assertGreaterThanOrEqual(1, (int) $adminRes->json('data.pending_services'));
        $this->assertGreaterThanOrEqual(1, (int) $adminRes->json('data.pending_reports'));
    }

    public function test_campaign_auto_expiration_blocks_provider_optin_and_public_catalog(): void
    {
        $fixture = $this->createProviderWithService('camp');

        $expiredCampaign = HolidayCampaign::create([
            'name' => 'Chiến dịch đã hết hạn',
            'slug' => 'expired-camp-'.strtolower(Str::random(6)),
            'badge_text' => 'EXPIRED',
            'discount_type' => 'percent',
            'discount_value' => 15,
            'starts_at' => now()->subDays(10),
            'ends_at' => now()->subHour(),
            'priority' => 10,
            'status' => 'active',
        ]);

        ServicePromotion::create([
            'holiday_campaign_id' => $expiredCampaign->id,
            'service_id' => $fixture['service']->id,
            'discount_type' => 'percent',
            'discount_value' => 15,
            'is_active' => true,
        ]);

        // Provider attempting to opt-in to expired campaign must be rejected (422) and campaign synced to ended
        Sanctum::actingAs($fixture['providerUser']);
        $this->putJson("/api/v1/provider/campaigns/{$expiredCampaign->id}/services", [
            'service_id' => $fixture['service']->id,
            'is_active' => true,
            'discount_value' => 20,
        ])->assertStatus(422);

        $this->assertSame('ended', $expiredCampaign->fresh()->status);
        $this->assertFalse((bool) ServicePromotion::where('holiday_campaign_id', $expiredCampaign->id)->first()->is_active);

        // Future campaign not yet started must NOT appear in public active catalog
        $futureCampaign = HolidayCampaign::create([
            'name' => 'Chiến dịch tương lai',
            'slug' => 'future-camp-'.strtolower(Str::random(6)),
            'badge_text' => 'UPCOMING',
            'discount_type' => 'percent',
            'discount_value' => 10,
            'starts_at' => now()->addDays(5),
            'ends_at' => now()->addDays(15),
            'priority' => 5,
            'status' => 'active',
        ]);

        AppCacheService::invalidate(AppCacheService::NS_CATALOG_CAMPAIGNS);
        $pubIds = collect($this->getJson('/api/v1/public/campaigns')->assertOk()->json('data'))->pluck('id');
        $this->assertFalse($pubIds->contains($expiredCampaign->id));
        $this->assertFalse($pubIds->contains($futureCampaign->id));
    }

    public function test_public_featured_posts_returns_max_6_latest_with_media_and_tags(): void
    {
        $user = $this->createUser(UserRole::Tourist->value, 'fp');
        SocialProfile::create([
            'user_id' => $user->id,
            'username' => 'fp_'.strtolower(Str::random(5)),
            'display_name' => 'Hải Đăng Explorer',
            'is_verified' => true,
        ]);
        $tag = Tag::firstOrCreate(['name' => 'dalat'], ['display_name' => 'Đà Lạt']);

        $createdIds = [];
        for ($i = 1; $i <= 8; $i++) {
            $post = Post::create([
                'user_id' => $user->id,
                'content' => "Bài viết du lịch số {$i}",
                'location_name' => 'Đà Lạt',
                'visibility' => 'public',
                'is_hidden' => false,
                'likes_count' => 100 - $i, // Older posts have more likes, newer must still come first!
            ]);
            $post->created_at = now()->addMinutes($i);
            $post->save();
            $post->tags()->attach($tag->id);

            PostMedia::create([
                'post_id' => $post->id,
                'url' => "https://api.socialtravelbooking.id.vn/storage/posts/sample-{$i}.jpg",
                'media_type' => 'image',
                'sort_order' => 0,
            ]);
            $createdIds[] = $post->id;
        }

        $res = $this->getJson('/api/v1/public/posts/featured')->assertOk();
        $data = $res->json('data');

        $this->assertCount(6, $data);
        // Latest created post (#8) must be first
        $this->assertSame($createdIds[7], $data[0]['id']);
        $this->assertSame('Hải Đăng Explorer', $data[0]['author']['display_name']);
        $this->assertTrue((bool) $data[0]['author']['is_verified']);
        $this->assertNotEmpty($data[0]['media'][0]['url']);
        $this->assertSame('Đà Lạt', $data[0]['tags'][0]['display_name']);
    }

    public function test_all_email_templates_render_with_brand_logo_and_official_domains_without_localhost(): void
    {
        config([
            'app.frontend_url' => 'http://localhost:5173',
            'app.mobile_app_url' => 'http://localhost:8081',
        ]);

        $mailSvc = app(TransactionalMailService::class);
        $this->assertSame('https://portal.socialtravelbooking.id.vn/provider/dashboard', $mailSvc->portalUrl('/provider/dashboard'));
        $this->assertSame('https://socialtravelbooking.id.vn', $mailSvc->touristAppUrl());

        $mailables = [
            new BookingConfirmedTicketMail([
                'booking_code' => 'STB-MAIL-01',
                'contact_name' => 'Nguyễn Văn A',
                'service_name' => 'Resort Đà Nẵng',
                'provider_name' => 'Coastal Partner',
                'schedule_label' => '15/12/2026 → 17/12/2026',
                'quantity' => 2,
                'total_amount_formatted' => '2.000.000 đ',
                'deposit_amount_formatted' => '600.000 đ',
                'remaining_amount_formatted' => '1.400.000 đ',
                'app_url' => $mailSvc->touristAppUrl(),
            ]),
            new BookingCancelledMail([
                'booking_code' => 'STB-MAIL-02',
                'contact_name' => 'Nguyễn Văn A',
                'service_name' => 'Resort Đà Nẵng',
                'schedule_label' => '15/12/2026',
                'cancel_reason' => 'Khách đổi lịch',
                'refund_note' => 'Hoàn 100% cọc',
                'app_url' => $mailSvc->touristAppUrl(),
            ]),
            new TripReminderMail([
                'booking_code' => 'STB-MAIL-03',
                'contact_name' => 'Nguyễn Văn A',
                'service_name' => 'Resort Đà Nẵng',
                'provider_name' => 'Coastal Partner',
                'schedule_label' => '15/12/2026',
                'app_url' => $mailSvc->touristAppUrl(),
            ]),
            new PostTripReviewPromptMail([
                'booking_code' => 'STB-MAIL-04',
                'contact_name' => 'Nguyễn Văn A',
                'service_name' => 'Resort Đà Nẵng',
                'provider_name' => 'Coastal Partner',
                'review_url' => $mailSvc->touristAppUrl(),
            ]),
            new ProviderOperationalMail([
                'subject' => 'Đơn đặt chỗ mới',
                'headline' => 'Bạn có đơn mới',
                'provider_name' => 'Coastal Partner',
                'intro' => 'khách vừa đặt dịch vụ.',
                'details' => ['Mã đơn' => 'STB-MAIL-05'],
                'action_label' => 'Mở cổng Đối tác',
                'action_url' => $mailSvc->portalUrl('/provider/bookings'),
            ]),
            new ProviderWeeklyDigestMail([
                'provider_name' => 'Coastal Partner',
                'period_label' => '05/12 - 12/12',
                'bookings_count' => 12,
                'weekly_revenue_formatted' => '18.500.000 đ',
                'rating_avg' => 4.9,
                'new_reviews_count' => 5,
                'wallet_balance_formatted' => '9.200.000 đ',
                'completed_count' => 10,
                'wallet_locked_formatted' => '1.500.000 đ',
                'dashboard_url' => $mailSvc->portalUrl('/provider/dashboard'),
            ]),
        ];

        foreach ($mailables as $mailable) {
            $html = $mailable->render();
            $this->assertStringContainsString('Social Travel', $html);
            $this->assertStringContainsString('https://socialtravelbooking.id.vn', $html);
            $this->assertStringContainsString('https://portal.socialtravelbooking.id.vn', $html);
            $this->assertStringNotContainsString('localhost', $html);
            $this->assertStringNotContainsString('127.0.0.1', $html);
        }
    }
}

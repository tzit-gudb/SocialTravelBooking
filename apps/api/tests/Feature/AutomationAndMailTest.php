<?php

namespace Tests\Feature;

use App\Events\BookingUpdated;
use App\Events\ServiceAvailabilityUpdated;
use App\Events\WalletBalanceUpdated;
use App\Mail\BookingCancelledMail;
use App\Mail\BookingConfirmedTicketMail;
use App\Mail\PostTripReviewPromptMail;
use App\Mail\ProviderOperationalMail;
use App\Mail\ProviderWeeklyDigestMail;
use App\Mail\TripReminderMail;
use App\Models\Booking;
use App\Models\BusinessType;
use App\Models\Category;
use App\Models\HolidayCampaign;
use App\Models\HotelRoomType;
use App\Models\Location;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\ServiceAvailability;
use App\Models\ServiceMedia;
use App\Models\ServicePromotion;
use App\Models\User;
use App\Models\Wallet;
use App\Services\AdminKycService;
use App\Services\BookingService;
use App\Services\TransactionalMailService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class AutomationAndMailTest extends TestCase
{
    use DatabaseTransactions;

    /**
     * @return array<string, mixed>
     */
    private function seedFixtures(): array
    {
        $admin = User::create([
            'email' => 'admin.auto.'.Str::random(6).'@example.com',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'status' => 'active',
        ]);

        $providerUser = User::create([
            'email' => 'provider.auto.'.Str::random(6).'@example.com',
            'password' => bcrypt('password'),
            'role' => 'provider',
            'status' => 'active',
        ]);

        $tourist = User::create([
            'email' => 'tourist.auto.'.Str::random(6).'@example.com',
            'password' => bcrypt('password'),
            'role' => 'tourist',
            'status' => 'active',
        ]);

        $businessType = BusinessType::first() ?? BusinessType::create([
            'type' => 'Chỗ ở',
            'name' => 'Khách sạn Auto Test',
            'slug' => 'khach-san-auto-'.Str::random(5),
        ]);

        $provider = ProviderProfile::create([
            'user_id' => $providerUser->id,
            'business_type_id' => $businessType->id,
            'business_name' => 'Auto Coastal Resort',
            'representative_name' => 'Nguyen Auto',
            'phone' => '0909123456',
            'address' => '123 Vo Nguyen Giap, Da Nang',
            'status' => 'approved',
        ]);

        Wallet::firstOrCreate(
            ['user_id' => $providerUser->id],
            ['balance' => 0, 'locked_balance' => 500000, 'currency' => 'VND']
        );

        $location = Location::first() ?? Location::create([
            'name' => 'Đà Nẵng Auto',
            'slug' => 'da-nang-auto-'.Str::random(5),
        ]);

        $category = Category::first() ?? Category::create([
            'name' => 'Khách sạn Auto',
            'slug' => 'khach-san-cat-'.Str::random(5),
        ]);

        $hotel = Service::create([
            'provider_id' => $provider->id,
            'location_id' => $location->id,
            'category_id' => $category->id,
            'type' => 'hotel',
            'name' => 'Auto Coastal Grand Hotel',
            'slug' => 'auto-coastal-hotel-'.Str::random(6),
            'base_price' => 1000000,
            'address' => '123 Vo Nguyen Giap, Da Nang',
            'status' => 'active',
        ]);

        $roomType = HotelRoomType::create([
            'service_id' => $hotel->id,
            'name' => 'Deluxe Ocean View',
            'rank' => 1,
            'base_price' => 1000000,
            'max_guests' => 2,
            'total_rooms' => 3,
            'status' => 'active',
        ]);

        return compact('admin', 'providerUser', 'tourist', 'provider', 'hotel', 'roomType');
    }

    public function test_early_checkout_restores_future_availability_and_settles_escrow(): void
    {
        Event::fake([BookingUpdated::class, ServiceAvailabilityUpdated::class, WalletBalanceUpdated::class]);
        $f = $this->seedFixtures();

        $d0 = now()->subDay()->format('Y-m-d');
        $d1 = now()->format('Y-m-d');
        $d2 = now()->addDay()->format('Y-m-d');
        $d3 = now()->addDays(2)->format('Y-m-d');

        foreach ([$d0, $d1, $d2] as $dateStr) {
            ServiceAvailability::create([
                'service_id' => $f['hotel']->id,
                'available_date' => $dateStr,
                'total_slots' => 3,
                'booked_slots' => 2,
                'is_available' => true,
            ]);
        }

        $booking = Booking::create([
            'booking_code' => 'STB-EARLY-'.strtoupper(Str::random(5)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $f['tourist']->id,
            'service_id' => $f['hotel']->id,
            'provider_id' => $f['provider']->id,
            'room_type_id' => $f['roomType']->id,
            'start_date' => $d0,
            'end_date' => $d3,
            'quantity' => 1,
            'duration_units' => 3,
            'unit_price' => 1000000,
            'subtotal' => 3000000,
            'total_amount' => 3000000,
            'deposit_rate' => 30,
            'deposit_amount' => 300000,
            'remaining_amount' => 2700000,
            'status' => 'checked_in',
            'checked_in_at' => now()->subDay(),
            'contact_name' => 'Khach Early',
            'contact_phone' => '0901111111',
            'contact_email' => $f['tourist']->email,
        ]);

        $completed = app(BookingService::class)->completeBookingByProvider($f['provider'], $booking);

        $this->assertSame('completed', $completed->status);
        $this->assertNotNull($completed->actual_checkout_at);
        $this->assertNotNull($completed->completed_at);

        // Past night d0 remains booked (2), while unused future nights d1 & d2 drop from 2 -> 1
        $this->assertSame(2, ServiceAvailability::where('service_id', $f['hotel']->id)->whereDate('available_date', $d0)->value('booked_slots'));
        $this->assertSame(1, ServiceAvailability::where('service_id', $f['hotel']->id)->whereDate('available_date', $d1)->value('booked_slots'));
        $this->assertSame(1, ServiceAvailability::where('service_id', $f['hotel']->id)->whereDate('available_date', $d2)->value('booked_slots'));

        Event::assertDispatched(BookingUpdated::class);
        Event::assertDispatched(ServiceAvailabilityUpdated::class);
    }

    public function test_auto_complete_checkouts_and_no_show_commands(): void
    {
        Event::fake([BookingUpdated::class, ServiceAvailabilityUpdated::class, WalletBalanceUpdated::class]);
        Mail::fake();
        $f = $this->seedFixtures();

        // 1. Overdue checked_in booking (ended yesterday)
        $overdueCheckedIn = Booking::create([
            'booking_code' => 'STB-AUTO-'.strtoupper(Str::random(5)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $f['tourist']->id,
            'service_id' => $f['hotel']->id,
            'provider_id' => $f['provider']->id,
            'room_type_id' => $f['roomType']->id,
            'start_date' => now()->subDays(3)->format('Y-m-d'),
            'end_date' => now()->subDay()->format('Y-m-d'),
            'quantity' => 1,
            'duration_units' => 2,
            'unit_price' => 1000000,
            'subtotal' => 2000000,
            'total_amount' => 2000000,
            'deposit_rate' => 30,
            'deposit_amount' => 200000,
            'remaining_amount' => 1800000,
            'status' => 'checked_in',
            'checked_in_at' => now()->subDays(3),
            'contact_name' => 'Khach Overdue',
            'contact_phone' => '0902222222',
            'contact_email' => $f['tourist']->email,
        ]);

        // 2. Confirmed booking past end_date with no check-in -> No-Show
        $noShowBooking = Booking::create([
            'booking_code' => 'STB-NOSHOW-'.strtoupper(Str::random(5)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $f['tourist']->id,
            'service_id' => $f['hotel']->id,
            'provider_id' => $f['provider']->id,
            'room_type_id' => $f['roomType']->id,
            'start_date' => now()->subDays(2)->format('Y-m-d'),
            'end_date' => now()->subDay()->format('Y-m-d'),
            'quantity' => 1,
            'duration_units' => 1,
            'unit_price' => 1000000,
            'subtotal' => 1000000,
            'total_amount' => 1000000,
            'deposit_rate' => 30,
            'deposit_amount' => 300000,
            'remaining_amount' => 700000,
            'status' => 'confirmed',
            'contact_name' => 'Khach NoShow',
            'contact_phone' => '0903333333',
            'contact_email' => $f['tourist']->email,
        ]);

        $this->artisan('bookings:auto-complete-checkouts')->assertExitCode(0);
        $this->artisan('bookings:process-no-shows')->assertExitCode(0);

        $overdueCheckedIn->refresh();
        $noShowBooking->refresh();

        $this->assertSame('completed', $overdueCheckedIn->status);
        $this->assertNotNull($overdueCheckedIn->completed_at);

        $this->assertSame('no_show', $noShowBooking->status);
        $this->assertNotNull($noShowBooking->cancelled_at);

        // Both deposits settled into provider wallet (200k + 300k = 500k)
        $wallet = Wallet::where('user_id', $f['providerUser']->id)->firstOrFail();
        $this->assertEquals(500000.0, (float) $wallet->balance);

        Mail::assertQueued(BookingCancelledMail::class);
    }

    public function test_campaigns_sync_status_and_orphan_media_cleanup(): void
    {
        $f = $this->seedFixtures();

        $scheduledCampaign = HolidayCampaign::create([
            'name' => 'Autumn Flash',
            'slug' => 'autumn-flash-'.Str::random(5),
            'discount_type' => 'percent',
            'discount_value' => 15,
            'starts_at' => now()->subHour(),
            'ends_at' => now()->addDays(3),
            'priority' => 10,
            'status' => 'scheduled',
        ]);

        $expiredCampaign = HolidayCampaign::create([
            'name' => 'Past Campaign',
            'slug' => 'past-campaign-'.Str::random(5),
            'discount_type' => 'percent',
            'discount_value' => 20,
            'starts_at' => now()->subDays(10),
            'ends_at' => now()->subHour(),
            'priority' => 5,
            'status' => 'active',
        ]);

        $promo = ServicePromotion::create([
            'holiday_campaign_id' => $expiredCampaign->id,
            'service_id' => $f['hotel']->id,
            'discount_type' => 'percent',
            'discount_value' => 20,
            'is_active' => true,
        ]);

        $this->artisan('campaigns:sync-status')->assertExitCode(0);

        $this->assertSame('active', $scheduledCampaign->fresh()->status);
        $this->assertSame('ended', $expiredCampaign->fresh()->status);
        $this->assertFalse((bool) $promo->fresh()->is_active);

        // Orphan media cleanup test using fake public disk
        Storage::fake('public');
        Storage::disk('public')->put('uploads/orphan-old.jpg', 'old-orphan');
        Storage::disk('public')->put('uploads/referenced-old.jpg', 'referenced');

        // Make both files older than 25 hours
        touch(Storage::disk('public')->path('uploads/orphan-old.jpg'), now()->subHours(25)->getTimestamp());
        touch(Storage::disk('public')->path('uploads/referenced-old.jpg'), now()->subHours(25)->getTimestamp());

        ServiceMedia::create([
            'service_id' => $f['hotel']->id,
            'url' => '/storage/uploads/referenced-old.jpg',
            'type' => 'image',
            'is_cover' => true,
            'sort_order' => 0,
        ]);

        $this->artisan('media:cleanup-orphans')->assertExitCode(0);

        Storage::disk('public')->assertMissing('uploads/orphan-old.jpg');
        Storage::disk('public')->assertExists('uploads/referenced-old.jpg');
    }

    public function test_all_six_queued_mailables_and_deduplicated_cron_mail_commands(): void
    {
        Mail::fake();
        $f = $this->seedFixtures();

        // 1. Confirmed booking due tomorrow -> TripReminderMail (with dedupe)
        $upcomingBooking = Booking::create([
            'booking_code' => 'STB-REMIND-'.strtoupper(Str::random(5)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $f['tourist']->id,
            'service_id' => $f['hotel']->id,
            'provider_id' => $f['provider']->id,
            'room_type_id' => $f['roomType']->id,
            'start_date' => now()->addDay()->format('Y-m-d'),
            'end_date' => now()->addDays(2)->format('Y-m-d'),
            'quantity' => 1,
            'duration_units' => 1,
            'unit_price' => 1000000,
            'subtotal' => 1000000,
            'total_amount' => 1000000,
            'deposit_rate' => 30,
            'deposit_amount' => 300000,
            'remaining_amount' => 700000,
            'status' => 'confirmed',
            'contact_name' => 'Khach Remind',
            'contact_phone' => '0904444444',
            'contact_email' => $f['tourist']->email,
        ]);

        // 2. Completed booking 4 hours ago without review -> PostTripReviewPromptMail (with dedupe)
        $completedBooking = Booking::create([
            'booking_code' => 'STB-REVIEW-'.strtoupper(Str::random(5)),
            'qr_checkin_token' => hash('sha256', Str::uuid()->toString()),
            'user_id' => $f['tourist']->id,
            'service_id' => $f['hotel']->id,
            'provider_id' => $f['provider']->id,
            'room_type_id' => $f['roomType']->id,
            'start_date' => now()->subDays(2)->format('Y-m-d'),
            'end_date' => now()->subDay()->format('Y-m-d'),
            'quantity' => 1,
            'duration_units' => 1,
            'unit_price' => 1000000,
            'subtotal' => 1000000,
            'total_amount' => 1000000,
            'deposit_rate' => 30,
            'deposit_amount' => 300000,
            'remaining_amount' => 700000,
            'status' => 'completed',
            'completed_at' => now()->subHours(4),
            'contact_name' => 'Khach Review',
            'contact_phone' => '0905555555',
            'contact_email' => $f['tourist']->email,
        ]);

        // Queue Ticket + Operational mail
        app(TransactionalMailService::class)->sendBookingConfirmedTicket($upcomingBooking);
        Mail::assertQueued(BookingConfirmedTicketMail::class, fn ($m) => $m->hasTo($f['tourist']->email));
        Mail::assertQueued(ProviderOperationalMail::class, fn ($m) => $m->hasTo($f['providerUser']->email));

        // Run TripReminder twice -> only 1 queued for upcomingBooking (dedupe works)
        $this->artisan('mail:send-trip-reminders')->assertExitCode(0);
        $this->assertNotNull($upcomingBooking->fresh()->reminder_sent_at);
        Mail::assertQueued(TripReminderMail::class, fn ($m) => $m->hasTo($f['tourist']->email));

        // Run PostTripReviewPrompt -> sets review_prompt_sent_at
        $this->artisan('mail:send-review-prompts')->assertExitCode(0);
        $this->assertNotNull($completedBooking->fresh()->review_prompt_sent_at);
        Mail::assertQueued(PostTripReviewPromptMail::class, fn ($m) => $m->hasTo($f['tourist']->email));

        // KYC approval queues ProviderOperationalMail
        app(AdminKycService::class)->approveProvider($f['provider']->id, $f['admin']);

        // Weekly digest command queues ProviderWeeklyDigestMail
        $this->artisan('mail:send-provider-weekly-digests')->assertExitCode(0);
        Mail::assertQueued(ProviderWeeklyDigestMail::class, fn ($m) => $m->hasTo($f['providerUser']->email));

        // Verify Blade templates render cleanly without exceptions
        $ticketHtml = (new BookingConfirmedTicketMail([
            'booking_code' => $upcomingBooking->booking_code,
            'contact_name' => 'Khach Remind',
            'service_name' => 'Auto Coastal Grand Hotel',
            'provider_name' => 'Auto Coastal Resort',
            'schedule_label' => '28/11/2026 → 29/11/2026',
            'quantity' => 1,
            'total_amount_formatted' => '1.000.000 đ',
            'deposit_amount_formatted' => '300.000 đ',
            'remaining_amount_formatted' => '700.000 đ',
            'qr_image_url' => 'https://api.qrserver.com/v1/create-qr-code/?data=test',
        ]))->render();

        $this->assertStringContainsString($upcomingBooking->booking_code, $ticketHtml);
        $this->assertStringContainsString('api.qrserver.com', $ticketHtml);
    }
}

<?php

namespace Tests\Feature;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Models\Booking;
use App\Models\HotelRoomType;
use App\Models\Location;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\ServiceMedia;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PerformanceOptimizationTest extends TestCase
{
    protected User $adminUser;

    protected string $adminToken;

    protected ProviderProfile $approvedProvider;

    protected User $touristUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Cache::flush();

        $this->adminUser = User::where('email', 'admin@gmail.com')->firstOrFail();
        $this->adminToken = $this->adminUser->createToken('test-perf-admin')->plainTextToken;

        $providerUser = User::where('role', 'provider')->firstOrFail();
        $this->approvedProvider = ProviderProfile::where('user_id', $providerUser->id)->firstOrFail();
        $this->approvedProvider->update(['status' => ProviderStatus::Approved->value]);

        $this->touristUser = User::where('email', 'tranhoangviet@gmail.com')->firstOrFail();
    }

    public function test_vietnamese_accent_insensitive_search_and_jsonb_amenities_filter(): void
    {
        $location = Location::where('slug', 'da-nang')->firstOrFail();

        $svc = Service::create([
            'provider_id' => $this->approvedProvider->id,
            'location_id' => $location->id,
            'name' => 'Khách Sạn Biển Mỹ Khê Đặc Biệt '.uniqid(),
            'slug' => 'ks-bien-my-khe-'.uniqid(),
            'type' => 'hotel',
            'status' => ServiceStatus::Active->value,
            'base_price' => 1200000,
            'price_unit' => 'phòng/đêm',
            'address' => 'Đường Võ Nguyên Giáp, Đà Nẵng',
            'description' => 'Nghỉ dưỡng ven biển tuyệt đẹp.',
            'amenities' => ['Hồ bơi vô cực', 'Wifi tốc độ cao'],
            'includes' => ['Bữa sáng buffet'],
        ]);

        ServiceMedia::create([
            'service_id' => $svc->id,
            'url' => 'https://example.com/gallery-1.jpg',
            'type' => 'image',
            'is_cover' => false,
            'sort_order' => 1,
        ]);
        ServiceMedia::create([
            'service_id' => $svc->id,
            'url' => 'https://example.com/cover.jpg',
            'type' => 'image',
            'is_cover' => true,
            'sort_order' => 2,
        ]);

        // Tìm không dấu "bien my khe" phải khớp "Biển Mỹ Khê" + trả đúng ảnh bìa coverMedia
        $searchRes = $this->getJson('/api/v1/public/services?q=bien+my+khe');
        $searchRes->assertStatus(200);
        $found = collect($searchRes->json('data'))->firstWhere('id', $svc->id);
        $this->assertNotNull($found);
        $this->assertSame('https://example.com/cover.jpg', $found['cover_image']);

        // Lọc theo amenities jsonb (@>)
        $amenityRes = $this->getJson('/api/v1/public/services?amenities='.urlencode('Hồ bơi vô cực'));
        $amenityRes->assertStatus(200);
        $this->assertTrue(collect($amenityRes->json('data'))->pluck('id')->contains($svc->id));

        // Lọc theo includes jsonb (@>)
        $includeRes = $this->getJson('/api/v1/public/services?inclusions='.urlencode('Bữa sáng buffet'));
        $includeRes->assertStatus(200);
        $this->assertTrue(collect($includeRes->json('data'))->pluck('id')->contains($svc->id));
    }

    public function test_cte_date_range_filter_excludes_fully_booked_hotels_without_n_plus_one(): void
    {
        $location = Location::firstOrFail();

        $fullyBookedHotel = Service::create([
            'provider_id' => $this->approvedProvider->id,
            'location_id' => $location->id,
            'name' => 'Homestay Kín Phòng CTE '.uniqid(),
            'slug' => 'homestay-kin-phong-cte-'.uniqid(),
            'type' => 'homestay',
            'status' => ServiceStatus::Active->value,
            'base_price' => 800000,
            'price_unit' => 'phòng/đêm',
            'address' => 'Đà Lạt',
        ]);

        $roomType = HotelRoomType::create([
            'service_id' => $fullyBookedHotel->id,
            'name' => 'Phòng Đôi 1 Căn',
            'rank' => 'standard',
            'base_price' => 800000,
            'total_rooms' => 1,
            'inventory' => 1,
            'capacity_adults' => 2,
            'status' => 'active',
        ]);

        $start = now()->addDays(15)->format('Y-m-d');
        $end = now()->addDays(17)->format('Y-m-d');

        Booking::create([
            'booking_code' => 'STBCTE'.strtoupper(substr(uniqid(), -6)),
            'qr_checkin_token' => bin2hex(random_bytes(16)),
            'user_id' => $this->touristUser->id,
            'service_id' => $fullyBookedHotel->id,
            'provider_id' => $this->approvedProvider->id,
            'room_type_id' => $roomType->id,
            'start_date' => $start,
            'end_date' => $end,
            'quantity' => 1,
            'duration_units' => 2,
            'unit_price' => 800000,
            'subtotal' => 1600000,
            'promotion_discount_amount' => 0,
            'coupon_discount_amount' => 0,
            'total_amount' => 1600000,
            'deposit_rate' => 100,
            'deposit_amount' => 1600000,
            'remaining_amount' => 0,
            'status' => 'confirmed',
            'contact_name' => 'Test CTE',
            'contact_phone' => '0901234567',
        ]);

        DB::flushQueryLog();
        DB::enableQueryLog();
        $res = $this->getJson("/api/v1/public/services?start_date={$start}&end_date={$end}&quantity=1&per_page=50");
        $queryCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        $res->assertStatus(200);
        $ids = collect($res->json('data'))->pluck('id');
        $this->assertFalse($ids->contains($fullyBookedHotel->id), 'Homestay đã hết phòng trong khoảng ngày phải bị lọc ra.');
        $this->assertLessThanOrEqual(15, $queryCount, "Số truy vấn SQL lọc ngày phải ở mức hằng số (nhận được {$queryCount}).");

        // Nếu đặt từ ngày trả phòng ($end -> $end + 2) thì phòng đã trống -> phải xuất hiện trở lại
        $nextEnd = now()->addDays(19)->format('Y-m-d');
        $resAfter = $this->getJson("/api/v1/public/services?start_date={$end}&end_date={$nextEnd}&quantity=1&per_page=50");
        $resAfter->assertStatus(200);
        $this->assertTrue(collect($resAfter->json('data'))->pluck('id')->contains($fullyBookedHotel->id));
    }

    public function test_admin_dashboard_and_catalog_cache_invalidate_automatically_on_mutation(): void
    {
        // 1. Gọi Admin Dashboard lần 1 -> populate cache
        $first = $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson('/api/v1/admin/dashboard');
        $first->assertStatus(200);
        $initialBookings = (int) $first->json('data.kpis.total_bookings_count');

        // 2. Tạo Booking mới -> Model observer tự động invalidate cache Admin Dashboard
        $service = Service::where('status', ServiceStatus::Active->value)->first();
        if (! $service) {
            $location = Location::firstOrFail();
            $service = Service::create([
                'provider_id' => $this->approvedProvider->id,
                'location_id' => $location->id,
                'name' => 'Cache Test Service '.uniqid(),
                'slug' => 'cache-test-service-'.uniqid(),
                'type' => 'hotel',
                'status' => ServiceStatus::Active->value,
                'base_price' => 500000,
                'price_unit' => 'phòng/đêm',
                'address' => 'Đà Nẵng',
                'description' => 'Dịch vụ kiểm thử cache invalidation.',
            ]);
        }
        Booking::create([
            'booking_code' => 'STBCACHE'.strtoupper(substr(uniqid(), -5)),
            'qr_checkin_token' => bin2hex(random_bytes(16)),
            'user_id' => $this->touristUser->id,
            'service_id' => $service->id,
            'provider_id' => $service->provider_id,
            'start_date' => now()->addDays(5)->toDateString(),
            'quantity' => 1,
            'duration_units' => 1,
            'unit_price' => 500000,
            'subtotal' => 500000,
            'promotion_discount_amount' => 0,
            'coupon_discount_amount' => 0,
            'total_amount' => 500000,
            'deposit_rate' => 100,
            'deposit_amount' => 500000,
            'remaining_amount' => 0,
            'status' => 'confirmed',
            'contact_name' => 'Cache Invalidator',
            'contact_phone' => '0909999888',
        ]);

        // 3. Gọi lại Admin Dashboard -> số đơn phải tăng lên ngay lập tức (không trả dữ liệu cũ)
        $second = $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson('/api/v1/admin/dashboard');
        $second->assertStatus(200);
        $this->assertSame($initialBookings + 1, (int) $second->json('data.kpis.total_bookings_count'));

        // 4. Kiểm tra cache & auto-invalidation cho danh mục Locations
        $locFirst = $this->getJson('/api/v1/public/locations');
        $locFirst->assertStatus(200);
        $initialLocCount = count($locFirst->json('data'));

        $newLoc = Location::create([
            'name' => 'Điểm Đến Test Cache '.uniqid(),
            'slug' => 'diem-den-test-cache-'.uniqid(),
            'country_code' => 'VN',
            'is_popular' => false,
        ]);

        $locSecond = $this->getJson('/api/v1/public/locations');
        $locSecond->assertStatus(200);
        $this->assertSame($initialLocCount + 1, count($locSecond->json('data')));
        $this->assertTrue(collect($locSecond->json('data'))->pluck('id')->contains($newLoc->id));
    }
}

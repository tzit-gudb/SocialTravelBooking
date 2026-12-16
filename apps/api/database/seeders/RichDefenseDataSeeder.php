<?php

namespace Database\Seeders;

use App\Services\AppCacheService;
use Illuminate\Database\Seeder;

class RichDefenseDataSeeder extends Seeder
{
    /**
     * Điều phối toàn bộ bộ Seeder làm giàu dữ liệu quy mô lớn (Stress-scale)
     * phục vụ bảo vệ đồ án Social Travel Booking.
     *
     * Thứ tự phụ thuộc:
     * 1. RichTouristsSeeder (+100 du khách, profiles, wallets)
     * 2. RichPromotionsAndCouponsSeeder (3 campaigns active, ~80 promotions, 10 coupons)
     * 3. RichBookingsAndRevenueSeeder (1.200 bookings đa trạng thái, payments, ví Provider)
     * 4. RichReviewsAndAbsaSeeder (~650 reviews phủ đều 189 dịch vụ + ABSA + 20 pending cho AI thật)
     * 5. RichSocialCommunitySeeder (+100 bài viết MXH, ~1.500 likes, ~450 comments, follows, saves)
     */
    public function run(): void
    {
        $this->call([
            RichTouristsSeeder::class,
            RichPromotionsAndCouponsSeeder::class,
            RichBookingsAndRevenueSeeder::class,
            RichReviewsAndAbsaSeeder::class,
            RichSocialCommunitySeeder::class,
        ]);

        AppCacheService::invalidateAdminDashboard();
        AppCacheService::invalidateProviderDashboard();

        $this->command?->info('Đã hoàn tất RichDefenseDataSeeder và xóa cache Admin/Provider Dashboard.');
    }
}

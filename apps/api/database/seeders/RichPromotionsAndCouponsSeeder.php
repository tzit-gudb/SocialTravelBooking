<?php

namespace Database\Seeders;

use App\Enums\ServiceStatus;
use App\Models\Coupon;
use App\Models\HolidayCampaign;
use App\Models\Service;
use App\Models\ServicePromotion;
use App\Models\User;
use App\Models\UserCoupon;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class RichPromotionsAndCouponsSeeder extends Seeder
{
    public function run(): void
    {
        $now = Carbon::now();
        $adminId = User::where('role', 'admin')->orderBy('id')->value('id');

        // 1. Ba chiến dịch lễ hội đang active kéo dài qua dịp bảo vệ đồ án (đến cuối tháng 01/2027)
        $campaignSpecs = [
            [
                'slug' => 'le-hoi-giang-sinh-nam-moi-2027',
                'name' => 'Lễ Hội Giáng Sinh & Năm Mới 2027',
                'badge_text' => '-15% Noel',
                'banner_url' => 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?auto=format&fit=crop&w=1400&q=80',
                'description' => 'Ưu đãi mùa lễ hội cuối năm dành cho khách sạn, homestay, tour trải nghiệm và phương tiện di chuyển trên toàn quốc.',
                'discount_type' => 'percent',
                'discount_value' => 15,
                'max_discount' => 600000,
                'starts_at' => $now->copy()->subDays(10)->startOfDay(),
                'ends_at' => $now->copy()->addDays(45)->endOfDay(),
                'priority' => 10,
                'status' => 'active',
            ],
            [
                'slug' => 'flash-sale-luu-tru-10-diem-den-hot',
                'name' => 'Flash Sale Lưu Trú 10 Điểm Đến Hot',
                'badge_text' => 'Hot -20%',
                'banner_url' => 'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1400&q=80',
                'description' => 'Săn deal lưu trú cao cấp giảm tới 20% tại Hà Nội, Đà Nẵng, Hội An, Phú Quốc, Đà Lạt, Sa Pa, Nha Trang, Hạ Long, Huế và TP.HCM.',
                'discount_type' => 'percent',
                'discount_value' => 20,
                'max_discount' => 800000,
                'starts_at' => $now->copy()->subDays(5)->startOfDay(),
                'ends_at' => $now->copy()->addDays(40)->endOfDay(),
                'priority' => 12,
                'status' => 'active',
            ],
            [
                'slug' => 'uu-dai-du-xuan-trai-nghiem-dau-nam-2027',
                'name' => 'Ưu Đãi Du Xuân & Trải Nghiệm Đầu Năm',
                'badge_text' => '-200K',
                'banner_url' => 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1400&q=80',
                'description' => 'Giảm trực tiếp 200.000₫ cho các tour khám phá di sản, du thuyền vịnh, nghỉ dưỡng sinh thái và thuê xe du lịch.',
                'discount_type' => 'fixed',
                'discount_value' => 200000,
                'max_discount' => 300000,
                'starts_at' => $now->copy()->subDays(3)->startOfDay(),
                'ends_at' => $now->copy()->addDays(60)->endOfDay(),
                'priority' => 8,
                'status' => 'active',
            ],
        ];

        $campaigns = [];
        foreach ($campaignSpecs as $spec) {
            $campaigns[$spec['slug']] = HolidayCampaign::updateOrCreate(
                ['slug' => $spec['slug']],
                $spec
            );
        }

        // 2. Gán ~80 service_promotions trải đều cả 4 loại hình & 10 điểm đến lớn
        $activeServices = Service::query()
            ->where('status', ServiceStatus::Active->value)
            ->orderBy('id')
            ->get(['id', 'type', 'base_price', 'slug']);

        $hotels = $activeServices->where('type', 'hotel')->values();
        $homestays = $activeServices->where('type', 'homestay')->values();
        $tours = $activeServices->where('type', 'tour')->values();
        $vehicles = $activeServices->where('type', 'vehicle')->values();

        $promoCount = 0;

        // Flash Sale Lưu Trú: chọn 36 khách sạn + 12 homestay trải đều
        $staySelection = collect();
        $hotelStep = max(1, intdiv($hotels->count(), 36));
        for ($i = 0; $i < $hotels->count() && $staySelection->count() < 36; $i += $hotelStep) {
            $staySelection->push($hotels[$i]);
        }
        $hsStep = max(1, intdiv(max(1, $homestays->count()), 12));
        for ($i = 0; $i < $homestays->count() && $staySelection->count() < 48; $i += $hsStep) {
            $staySelection->push($homestays[$i]);
        }

        foreach ($staySelection->values() as $idx => $svc) {
            $boost = ($idx % 4 === 0) ? 25 : 20;
            ServicePromotion::updateOrCreate(
                [
                    'holiday_campaign_id' => $campaigns['flash-sale-luu-tru-10-diem-den-hot']->id,
                    'service_id' => $svc->id,
                ],
                [
                    'discount_type' => 'percent',
                    'discount_value' => $boost,
                    'is_active' => true,
                ]
            );
            $promoCount++;
        }

        // Lễ Hội Giáng Sinh & Năm Mới: 18 khách sạn/homestay khác + 6 tour
        $noelServices = $hotels->slice(1)->filter(fn ($s, $k) => $k % 7 === 0)->take(14)
            ->concat($homestays->slice(1)->filter(fn ($s, $k) => $k % 5 === 0)->take(4))
            ->concat($tours->take(6))
            ->unique('id')
            ->values();

        foreach ($noelServices as $idx => $svc) {
            ServicePromotion::updateOrCreate(
                [
                    'holiday_campaign_id' => $campaigns['le-hoi-giang-sinh-nam-moi-2027']->id,
                    'service_id' => $svc->id,
                ],
                [
                    'discount_type' => 'percent',
                    'discount_value' => ($idx % 3 === 0) ? 18 : 15,
                    'is_active' => true,
                ]
            );
            $promoCount++;
        }

        // Ưu Đãi Du Xuân: 8 tour + 6 thuê xe
        $springServices = $tours->slice(4)->take(8)
            ->concat($vehicles->take(6))
            ->unique('id')
            ->values();

        foreach ($springServices as $svc) {
            $fixedVal = ((float) $svc->base_price) >= 900000 ? 200000 : 100000;
            ServicePromotion::updateOrCreate(
                [
                    'holiday_campaign_id' => $campaigns['uu-dai-du-xuan-trai-nghiem-dau-nam-2027']->id,
                    'service_id' => $svc->id,
                ],
                [
                    'discount_type' => 'fixed',
                    'discount_value' => $fixedVal,
                    'is_active' => true,
                ]
            );
            $promoCount++;
        }

        // 3. Tạo 10 mã giảm giá (public & private) còn hạn đến cuối Q1/2027
        $couponSpecs = [
            ['code' => 'NOEL2026', 'type' => 'percent', 'discount_value' => 15, 'min_order_amount' => 500000, 'usage_limit' => 500, 'per_user_limit' => 2, 'visibility' => 'public'],
            ['code' => 'NEWYEAR27', 'type' => 'fixed', 'discount_value' => 200000, 'min_order_amount' => 1200000, 'usage_limit' => 400, 'per_user_limit' => 2, 'visibility' => 'public'],
            ['code' => 'STAY150K', 'type' => 'fixed', 'discount_value' => 150000, 'min_order_amount' => 800000, 'usage_limit' => 600, 'per_user_limit' => 3, 'visibility' => 'public'],
            ['code' => 'TOUR12', 'type' => 'percent', 'discount_value' => 12, 'min_order_amount' => 400000, 'usage_limit' => 400, 'per_user_limit' => 2, 'visibility' => 'public'],
            ['code' => 'HOMESTAY10', 'type' => 'percent', 'discount_value' => 10, 'min_order_amount' => 350000, 'usage_limit' => 500, 'per_user_limit' => 3, 'visibility' => 'public'],
            ['code' => 'VEHICLE80K', 'type' => 'fixed', 'discount_value' => 80000, 'min_order_amount' => 300000, 'usage_limit' => 300, 'per_user_limit' => 2, 'visibility' => 'public'],
            ['code' => 'FLASHSALE25', 'type' => 'percent', 'discount_value' => 25, 'min_order_amount' => 2000000, 'usage_limit' => 150, 'per_user_limit' => 1, 'visibility' => 'public'],
            ['code' => 'GROUP500K', 'type' => 'fixed', 'discount_value' => 500000, 'min_order_amount' => 4000000, 'usage_limit' => 200, 'per_user_limit' => 2, 'visibility' => 'public'],
            ['code' => 'MEMBER300K', 'type' => 'fixed', 'discount_value' => 300000, 'min_order_amount' => 1500000, 'usage_limit' => 150, 'per_user_limit' => 1, 'visibility' => 'private'],
            ['code' => 'LOYALTY18', 'type' => 'percent', 'discount_value' => 18, 'min_order_amount' => 1000000, 'usage_limit' => 150, 'per_user_limit' => 1, 'visibility' => 'private'],
        ];

        $coupons = [];
        foreach ($couponSpecs as $spec) {
            $coupons[$spec['code']] = Coupon::updateOrCreate(
                ['code' => $spec['code']],
                [
                    'type' => $spec['type'],
                    'discount_value' => $spec['discount_value'],
                    'min_order_amount' => $spec['min_order_amount'],
                    'usage_limit' => $spec['usage_limit'],
                    'per_user_limit' => $spec['per_user_limit'],
                    'valid_from' => $now->copy()->subDays(15)->startOfDay(),
                    'valid_until' => $now->copy()->addDays(105)->endOfDay(),
                    'created_by' => $adminId,
                    'visibility' => $spec['visibility'],
                ]
            );
        }

        // 4. Phân bổ user_coupons cho các du khách mới & tặng 3 mã mới cho tài khoản demo chính
        $seededTourists = User::where('email', 'like', 'tourist.%@stb.vn')->orderBy('id')->pluck('id')->all();
        $couponList = array_values($coupons);
        $userCouponsSynced = 0;

        foreach ($seededTourists as $idx => $userId) {
            // Mỗi du khách sở hữu 2 mã giảm giá
            for ($k = 0; $k < 2; $k++) {
                $coupon = $couponList[($idx + $k * 3) % count($couponList)];
                UserCoupon::updateOrCreate(
                    ['coupon_id' => $coupon->id, 'user_id' => $userId],
                    [
                        'granted_by' => $adminId,
                        'note' => 'Ưu đãi mùa lễ hội cuối năm & chào năm mới 2027',
                        'granted_at' => $now->copy()->subDays(($idx % 12) + 1),
                    ]
                );
                $userCouponsSynced++;
            }
        }

        $mainTourist = User::where('email', 'tranhoangviet@gmail.com')->first();
        if ($mainTourist) {
            foreach (['NOEL2026', 'NEWYEAR27', 'MEMBER300K'] as $code) {
                UserCoupon::updateOrCreate(
                    ['coupon_id' => $coupons[$code]->id, 'user_id' => $mainTourist->id],
                    [
                        'granted_by' => $adminId,
                        'note' => 'Quà tặng thành viên thân thiết Social Travel Booking',
                        'granted_at' => $now->copy()->subDays(2),
                    ]
                );
                $userCouponsSynced++;
            }
        }

        $this->command?->info("Đã đồng bộ 3 chiến dịch active, {$promoCount} service_promotions, 10 coupons và {$userCouponsSynced} user_coupons.");
    }
}

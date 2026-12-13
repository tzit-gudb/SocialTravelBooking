<?php

namespace Database\Seeders;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\BusinessType;
use App\Models\Category;
use App\Models\HotelRoomType;
use App\Models\Location;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\ServiceAvailability;
use App\Models\ServiceMedia;
use App\Models\ServicePolicy;
use App\Models\ServiceSchedule;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class Vietnam34ProvincesMarketplaceSeeder extends Seeder
{
    private const DEFAULT_PASSWORD = 'Password@123';

    /** @var array<int, string> */
    private const HOTEL_IMAGES = [
        'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=1200&q=80',
    ];

    /** @var array<int, string> */
    private const HOMESTAY_IMAGES = [
        'https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=1200&q=80',
    ];

    /** @var array<int, string> */
    private const TOUR_IMAGES = [
        'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1504457047772-27faf1c00561?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1200&q=80',
    ];

    /** @var array<int, string> */
    private const VEHICLE_IMAGES = [
        'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=1200&q=80',
    ];

    /**
     * 34 Tỉnh/Thành phố trực thuộc TW (Nghị quyết 202/2025/QH15) kèm tọa độ tâm du lịch, khu vực & phong cách lưu trú đặc trưng.
     *
     * @var array<int, array<string, mixed>>
     */
    private const PROVINCES_34 = [
        ['slug' => 'ha-noi', 'short' => 'Hà Nội', 'hub' => 'Hoàn Kiếm', 'lat' => 21.0285, 'lng' => 105.8542, 'addr' => '36 Hàng Bông, Hoàn Kiếm, Hà Nội', 'tier' => 1, 'style' => 'Phố cổ & Hồ Gươm', 'second_stay' => true],
        ['slug' => 'hue', 'short' => 'Huế', 'hub' => 'Sông Hương', 'lat' => 16.4637, 'lng' => 107.5909, 'addr' => '28 Lê Lợi, Phú Hội, TP. Huế', 'tier' => 1, 'style' => 'Cố đô & Sông Hương', 'second_stay' => true],
        ['slug' => 'hai-phong', 'short' => 'Hải Phòng', 'hub' => 'Cát Bà', 'lat' => 20.7278, 'lng' => 107.0482, 'addr' => '18 Đường 1/4, Thị trấn Cát Bà, Hải Phòng', 'tier' => 1, 'style' => 'Vịnh Lan Hạ & Đảo Cát Bà', 'second_stay' => true],
        ['slug' => 'da-nang', 'short' => 'Đà Nẵng', 'hub' => 'Mỹ Khê', 'lat' => 16.0544, 'lng' => 108.2410, 'addr' => '126 Võ Nguyên Giáp, Sơn Trà, Đà Nẵng', 'tier' => 1, 'style' => 'Biển Mỹ Khê & Cầu Rồng', 'second_stay' => false],
        ['slug' => 'tp-ho-chi-minh', 'short' => 'TP.HCM', 'hub' => 'Quận 1', 'lat' => 10.7769, 'lng' => 106.7009, 'addr' => '82 Đồng Khởi, Bến Nghé, Quận 1, TP.HCM', 'tier' => 1, 'style' => 'Trung tâm Sài Gòn & Vũng Tàu', 'second_stay' => true, 'sub_stay' => ['name' => 'Vũng Tàu Marina Seafront Boutique Hotel', 'lat' => 10.3460, 'lng' => 107.0843, 'addr' => '54 Thùy Vân, Bãi Sau, Vũng Tàu']],
        ['slug' => 'can-tho', 'short' => 'Cần Thơ', 'hub' => 'Bến Ninh Kiều', 'lat' => 10.0342, 'lng' => 105.7875, 'addr' => '42 Hai Bà Trưng, Ninh Kiều, Cần Thơ', 'tier' => 1, 'style' => 'Bến Ninh Kiều & Chợ nổi', 'second_stay' => true],
        ['slug' => 'quang-ninh', 'short' => 'Quảng Ninh', 'hub' => 'Bãi Cháy - Hạ Long', 'lat' => 20.9517, 'lng' => 107.0458, 'addr' => '19 Hạ Long, Bãi Cháy, TP. Hạ Long, Quảng Ninh', 'tier' => 1, 'style' => 'Vịnh Hạ Long', 'second_stay' => true],
        ['slug' => 'cao-bang', 'short' => 'Cao Bằng', 'hub' => 'TP. Cao Bằng', 'lat' => 22.6657, 'lng' => 106.2579, 'addr' => '65 Kim Đồng, Hợp Giang, Cao Bằng', 'tier' => 2, 'style' => 'Non nước Cao Bằng & Thác Bản Giốc', 'second_stay' => false],
        ['slug' => 'lang-son', 'short' => 'Lạng Sơn', 'hub' => 'TP. Lạng Sơn', 'lat' => 21.8537, 'lng' => 106.7615, 'addr' => '32 Hùng Vương, Chi Lăng, Lạng Sơn', 'tier' => 2, 'style' => 'Xứ Lạng & Mẫu Sơn', 'second_stay' => false],
        ['slug' => 'lai-chau', 'short' => 'Lai Châu', 'hub' => 'TP. Lai Châu', 'lat' => 22.3964, 'lng' => 103.4582, 'addr' => '18 Trần Phú, Tân Phong, Lai Châu', 'tier' => 2, 'style' => 'Đèo Ô Quy Hồ & Cao nguyên Sìn Hồ', 'second_stay' => false],
        ['slug' => 'dien-bien', 'short' => 'Điện Biên', 'hub' => 'Điện Biên Phủ', 'lat' => 21.3860, 'lng' => 103.0230, 'addr' => '94 Võ Nguyên Giáp, Mường Thanh, Điện Biên Phủ', 'tier' => 2, 'style' => 'Lịch sử Điện Biên Phủ', 'second_stay' => false],
        ['slug' => 'son-la', 'short' => 'Sơn La', 'hub' => 'Mộc Châu', 'lat' => 20.8442, 'lng' => 104.6435, 'addr' => '25 Tiểu khu 14, Thị trấn Mộc Châu, Sơn La', 'tier' => 2, 'style' => 'Đồi chè Mộc Châu & Tà Xùa', 'second_stay' => true],
        ['slug' => 'thanh-hoa', 'short' => 'Thanh Hóa', 'hub' => 'Sầm Sơn & Pù Luông', 'lat' => 19.7426, 'lng' => 105.9056, 'addr' => '88 Hồ Xuân Hương, TP. Sầm Sơn, Thanh Hóa', 'tier' => 2, 'style' => 'Biển Sầm Sơn & Sinh thái Pù Luông', 'second_stay' => true],
        ['slug' => 'nghe-an', 'short' => 'Nghệ An', 'hub' => 'Cửa Lò & TP. Vinh', 'lat' => 18.8075, 'lng' => 105.7192, 'addr' => '120 Bình Minh, Nghi Hương, Cửa Lò, Nghệ An', 'tier' => 2, 'style' => 'Biển Cửa Lò & Xứ Nghệ', 'second_stay' => false],
        ['slug' => 'ha-tinh', 'short' => 'Hà Tĩnh', 'hub' => 'Thiên Cầm', 'lat' => 18.2572, 'lng' => 106.1128, 'addr' => '15 Khu du lịch Biển Thiên Cầm, Cẩm Xuyên, Hà Tĩnh', 'tier' => 2, 'style' => 'Biển Thiên Cầm thanh bình', 'second_stay' => false],
        ['slug' => 'tuyen-quang', 'short' => 'Tuyên Quang', 'hub' => 'Đồng Văn - Hà Giang', 'lat' => 23.2768, 'lng' => 105.3633, 'addr' => '14 Phố Cổ Đồng Văn, Tuyên Quang', 'tier' => 2, 'style' => 'Cao nguyên đá Đồng Văn', 'second_stay' => true],
        ['slug' => 'lao-cai', 'short' => 'Lào Cai', 'hub' => 'Sa Pa', 'lat' => 22.3364, 'lng' => 103.8438, 'addr' => '22 Xuân Viên, Trung tâm Sa Pa, Lào Cai', 'tier' => 1, 'style' => 'Thị trấn sương mù Sa Pa', 'second_stay' => false],
        ['slug' => 'thai-nguyen', 'short' => 'Thái Nguyên', 'hub' => 'Hồ Ba Bể & Tân Cương', 'lat' => 21.5942, 'lng' => 105.8482, 'addr' => '45 Hoàng Văn Thụ, TP. Thái Nguyên', 'tier' => 2, 'style' => 'Đồi chè Tân Cương & Hồ Ba Bể', 'second_stay' => false],
        ['slug' => 'phu-tho', 'short' => 'Phú Thọ', 'hub' => 'Tam Đảo & Việt Trì', 'lat' => 21.4567, 'lng' => 105.6439, 'addr' => '09 Khu 1, Thị trấn Tam Đảo, Phú Thọ', 'tier' => 2, 'style' => 'Mây núi Tam Đảo & Đất Tổ', 'second_stay' => true],
        ['slug' => 'bac-ninh', 'short' => 'Bắc Ninh', 'hub' => 'Kinh Bắc', 'lat' => 21.1861, 'lng' => 106.0763, 'addr' => '52 Lý Thái Tổ, TP. Bắc Ninh', 'tier' => 2, 'style' => 'Quan họ Kinh Bắc & Tây Yên Tử', 'second_stay' => false],
        ['slug' => 'hung-yen', 'short' => 'Hưng Yên', 'hub' => 'Phố Hiến', 'lat' => 20.6464, 'lng' => 106.0511, 'addr' => '18 Nguyễn Văn Linh, TP. Hưng Yên', 'tier' => 2, 'style' => 'Di tích Phố Hiến & Biển Cồn Vành', 'second_stay' => false],
        ['slug' => 'ninh-binh', 'short' => 'Ninh Bình', 'hub' => 'Tràng An - Tam Cốc', 'lat' => 20.2175, 'lng' => 105.9362, 'addr' => '26 Bến Thuyền Tam Cốc, Hoa Lư, Ninh Bình', 'tier' => 1, 'style' => 'Non nước Tràng An - Tam Cốc', 'second_stay' => true],
        ['slug' => 'quang-tri', 'short' => 'Quảng Trị', 'hub' => 'Phong Nha - Đồng Hới', 'lat' => 17.5906, 'lng' => 106.2833, 'addr' => '12 Đường DT20, Thị trấn Phong Nha, Quảng Trị', 'tier' => 2, 'style' => 'Vương quốc hang động Phong Nha', 'second_stay' => true],
        ['slug' => 'quang-ngai', 'short' => 'Quảng Ngãi', 'hub' => 'Măng Đen & Lý Sơn', 'lat' => 14.5960, 'lng' => 108.2950, 'addr' => '38 Phạm Văn Đồng, Thị trấn Măng Đen, Quảng Ngãi', 'tier' => 2, 'style' => 'Rừng thông Măng Đen & Đảo Lý Sơn', 'second_stay' => true],
        ['slug' => 'khanh-hoa', 'short' => 'Khánh Hòa', 'hub' => 'Nha Trang', 'lat' => 12.2388, 'lng' => 109.1967, 'addr' => '76 Trần Phú, Lộc Thọ, Nha Trang, Khánh Hòa', 'tier' => 1, 'style' => 'Vịnh biển Nha Trang & Vĩnh Hy', 'second_stay' => true],
        ['slug' => 'dak-lak', 'short' => 'Đắk Lắk', 'hub' => 'Buôn Ma Thuột & Tuy Hòa', 'lat' => 12.6667, 'lng' => 108.0500, 'addr' => '29 Nguyễn Tất Thành, Buôn Ma Thuột, Đắk Lắk', 'tier' => 2, 'style' => 'Thủ phủ cà phê & Hoa vàng Phú Yên', 'second_stay' => true, 'sub_stay' => ['name' => 'Tuy Hòa Gành Đá Đĩa Coastal Resort', 'lat' => 13.0955, 'lng' => 109.3209, 'addr' => '108 Độc Lập, Tuy Hòa, Đắk Lắk']],
        ['slug' => 'lam-dong', 'short' => 'Lâm Đồng', 'hub' => 'Đà Lạt & Mũi Né', 'lat' => 11.9404, 'lng' => 108.4380, 'addr' => '15 Trần Quốc Toản, Phường 1, Đà Lạt, Lâm Đồng', 'tier' => 1, 'style' => 'Thành phố ngàn hoa & Biển Mũi Né', 'second_stay' => true, 'sub_stay' => ['name' => 'Mũi Né Sand Dunes Beach Resort', 'lat' => 10.9522, 'lng' => 108.2872, 'addr' => '142 Nguyễn Đình Chiểu, Mũi Né, Lâm Đồng']],
        ['slug' => 'gia-lai', 'short' => 'Gia Lai', 'hub' => 'Quy Nhơn - Kỳ Co', 'lat' => 13.7696, 'lng' => 109.2236, 'addr' => '58 An Dương Vương, TP. Quy Nhơn, Gia Lai', 'tier' => 1, 'style' => 'Biển xanh Quy Nhơn & Phố núi Pleiku', 'second_stay' => true],
        ['slug' => 'dong-nai', 'short' => 'Đồng Nai', 'hub' => 'Nam Cát Tiên & Biên Hòa', 'lat' => 10.9574, 'lng' => 106.8427, 'addr' => '44 Hà Huy Giáp, Biên Hòa, Đồng Nai', 'tier' => 2, 'style' => 'Rừng sinh thái Cát Tiên', 'second_stay' => false],
        ['slug' => 'tay-ninh', 'short' => 'Tây Ninh', 'hub' => 'Núi Bà Đen', 'lat' => 11.3652, 'lng' => 106.1190, 'addr' => '72 Cách Mạng Tháng 8, TP. Tây Ninh', 'tier' => 2, 'style' => 'Nóc nhà Nam Bộ Núi Bà Đen', 'second_stay' => false],
        ['slug' => 'vinh-long', 'short' => 'Vĩnh Long', 'hub' => 'Cù lao An Bình', 'lat' => 10.2537, 'lng' => 105.9722, 'addr' => '21 Lê Thái Tổ, TP. Vĩnh Long', 'tier' => 2, 'style' => 'Miệt vườn sông Tiền & Xứ Dừa', 'second_stay' => false],
        ['slug' => 'dong-thap', 'short' => 'Đồng Tháp', 'hub' => 'Sa Đéc & Tràm Chim', 'lat' => 10.2923, 'lng' => 105.7568, 'addr' => '34 Nguyễn Sinh Sắc, TP. Sa Đéc, Đồng Tháp', 'tier' => 2, 'style' => 'Làng hoa Sa Đéc & Đất Sen Hồng', 'second_stay' => false],
        ['slug' => 'an-giang', 'short' => 'An Giang', 'hub' => 'Phú Quốc', 'lat' => 10.2180, 'lng' => 103.9610, 'addr' => '98 Trần Hưng Đạo, Dương Đông, Phú Quốc, An Giang', 'tier' => 1, 'style' => 'Đảo Ngọc Phú Quốc & Thất Sơn', 'second_stay' => false],
        ['slug' => 'ca-mau', 'short' => 'Cà Mau', 'hub' => 'Đất Mũi & TP. Cà Mau', 'lat' => 9.1768, 'lng' => 105.1524, 'addr' => '16 Hùng Vương, TP. Cà Mau', 'tier' => 2, 'style' => 'Cực Nam Tổ quốc & Rừng U Minh Hạ', 'second_stay' => false],
    ];

    public function run(): void
    {
        $businessTypes = BusinessType::all()->keyBy('slug');
        $categories = Category::all()->keyBy('slug');
        $locations = Location::all()->keyBy('slug');
        $policies = ServicePolicy::all()->keyBy('slug');

        $hotelBt = $businessTypes->get('khach-san') ?? $businessTypes->first();
        $tourBt = $businessTypes->get('tour-du-lich-trai-nghiem') ?? $businessTypes->first();
        $vehicleBt = $businessTypes->get('phuong-tien-di-chuyen') ?? $businessTypes->first();

        $catHotel = $categories->get('khach-san-khu-nghi-duong') ?? $categories->first();
        $catHomestay = $categories->get('homestay-villa-bungalow') ?? $catHotel;
        $catTourCulture = $categories->get('van-hoa-lich-su-tam-linh') ?? $categories->first();
        $catTourNature = $categories->get('trekking-cam-trai-san-may') ?? $catTourCulture;
        $catTourSea = $categories->get('bien-dao-lan-ngam-san-ho') ?? $catTourCulture;
        $catVehicle = $categories->get('thue-xe-dua-don-san-bay') ?? $categories->first();

        $stayPolicyIds = collect([
            'nhan-phong-14h-tra-phong-12h',
            'cancellation-mien-phi-huy-phong-truoc-48-gio',
            'check-in-nhanh-qr-code',
            'rules-chinh-sach-tre-em-mien-phi-tre-duoi-6-tuoi-ngu-chung',
            'khong-hut-thuoc',
        ])->map(fn (string $s) => $policies->get($s)?->id)->filter()->values()->all();

        $tourPolicyIds = collect([
            'checkin-co-mat-tai-diem-tap-trung-truoc-gio-khoi-hanh-30-phut',
            'dat-coc-giu-cho-30',
            'mien-phi-huy-doi-ngay-24h',
            'check-in-nhanh-qr-code',
        ])->map(fn (string $s) => $policies->get($s)?->id)->filter()->values()->all();

        $vehiclePolicyIds = collect([
            'checkin-giao-nhan-xe-linh-hoat-trong-khung-0700-2100',
            'rules-yeu-cau-bang-lai-xe-hop-le-con-hieu-luc',
            'mien-phi-huy-doi-ngay-24h',
        ])->map(fn (string $s) => $policies->get($s)?->id)->filter()->values()->all();

        // 1. Gán tọa độ chuẩn cho các dịch vụ Demo hiện hữu chưa có latitude/longitude
        $this->backfillExistingServiceCoordinates();

        // 2. Seed 34 NCC Chỗ ở (1 NCC đại diện / tỉnh) + 1–2 cơ sở lưu trú chi tiết mỗi tỉnh
        $staysCreated = 0;
        foreach (self::PROVINCES_34 as $idx => $prov) {
            $loc = $locations->get($prov['slug']);
            if (! $loc) {
                continue;
            }

            $provider = $this->upsertProvider(
                email: "stay.{$prov['slug']}@stb.vn",
                businessName: "Hệ thống Lưu trú {$prov['short']} Horizon Hospitality",
                businessTypeId: $hotelBt->id,
                phone: '0908'.str_pad((string) (100000 + $idx * 137), 6, '0', STR_PAD_LEFT),
                address: $prov['addr'],
                description: "Đối tác lưu trú chính thức tại {$prov['short']}, quản lý các khách sạn & homestay vị trí trung tâm khu vực {$prov['hub']}."
            );

            $baseHotelPrice = $prov['tier'] === 1 ? 1150000 : 750000;
            $hotelSlug = "stb-34-hotel-{$prov['slug']}";
            $hotelImg1 = self::HOTEL_IMAGES[$idx % count(self::HOTEL_IMAGES)];
            $hotelImg2 = self::HOTEL_IMAGES[($idx + 3) % count(self::HOTEL_IMAGES)];

            $hotel = $this->upsertStayService(
                provider: $provider,
                categoryId: $catHotel->id,
                locationId: $loc->id,
                slug: $hotelSlug,
                name: "{$prov['short']} Horizon Central Hotel & Suites",
                type: 'hotel',
                basePrice: $baseHotelPrice,
                address: $prov['addr'],
                lat: (float) $prov['lat'],
                lng: (float) $prov['lng'],
                description: "Khách sạn 4 sao tọa lạc ngay trung tâm {$prov['hub']} ({$prov['short']}), thuận tiện di chuyển tới các điểm {$prov['style']}. Thiết kế đương đại, phòng cách âm tốt, phục vụ bữa sáng đặc sản địa phương mỗi ngày.",
                amenities: ['Wifi tốc độ cao miễn phí', 'Điều hòa 2 chiều', 'Bữa sáng buffet', 'Lễ tân 24/7', 'Thang máy', 'Bãi đỗ xe miễn phí', 'Quầy bar & Cafe sảnh', 'Dịch vụ giặt ủi'],
                includes: ['Bữa sáng hàng ngày cho 2 khách/phòng', 'Nước suối, trà và cà phê miễn phí trong phòng', 'Wifi tốc độ cao toàn khuôn viên', 'Thuế VAT và phí dịch vụ'],
                excludes: ['Chi phí minibar & đồ uống gọi riêng', 'Dịch vụ đưa đón sân bay/ga tàu theo yêu cầu', 'Phụ thu nhận phòng sớm hoặc trả phòng muộn'],
                ratingAvg: round(4.6 + (($idx % 4) * 0.1), 1),
                images: [$hotelImg1, $hotelImg2],
                policyIds: $stayPolicyIds,
                rooms: [
                    [
                        'name' => 'Phòng Superior Trung Tâm (28m²)',
                        'rank' => 1,
                        'description' => 'Phòng 1 giường Queen hoặc 2 giường đơn, cửa sổ thoáng đón nắng sáng, đầy đủ bàn làm việc và phòng tắm vòi sen nóng lạnh.',
                        'base_price' => $baseHotelPrice,
                        'total_rooms' => 14,
                        'capacity_adults' => 2,
                        'capacity_children' => 1,
                        'amenities' => ['1 giường Queen / 2 giường đơn', 'TV Smart 43 inch', 'Máy sấy tóc', 'Ấm đun siêu tốc'],
                    ],
                    [
                        'name' => 'Phòng Deluxe Ban Công Ngắm Cảnh (36m²)',
                        'rank' => 2,
                        'description' => "Không gian rộng rãi có ban công riêng hướng về khu vực {$prov['hub']}, ghế thư giãn và bồn tắm nằm cao cấp.",
                        'base_price' => (int) round($baseHotelPrice * 1.35),
                        'total_rooms' => 10,
                        'capacity_adults' => 2,
                        'capacity_children' => 2,
                        'amenities' => ['Giường King 1m8', 'Ban công riêng', 'Bồn tắm nằm', 'Minibar & Két an toàn'],
                    ],
                    [
                        'name' => 'Phòng Family Connecting Suite (58m²)',
                        'rank' => 3,
                        'description' => 'Thiết kế lý tưởng cho gia đình hoặc nhóm 4 người với 2 giường lớn, khu vực tiếp khách riêng biệt và tầm nhìn toàn cảnh thành phố.',
                        'base_price' => (int) round($baseHotelPrice * 1.85),
                        'total_rooms' => 6,
                        'capacity_adults' => 4,
                        'capacity_children' => 2,
                        'amenities' => ['2 giường King', 'Phòng khách riêng', '2 phòng tắm', 'Miễn phí nôi trẻ em'],
                    ],
                ],
            );
            if ($hotel) {
                $staysCreated++;
            }

            // Cơ sở lưu trú thứ 2 (Homestay / Boutique Retreat) cho các tỉnh du lịch có nhu cầu cao
            if (! empty($prov['second_stay'])) {
                $sub = $prov['sub_stay'] ?? null;
                $stay2Name = $sub ? $sub['name'] : "{$prov['short']} Garden & Local Boutique Homestay";
                $stay2Lat = $sub ? (float) $sub['lat'] : round((float) $prov['lat'] + 0.0085, 6);
                $stay2Lng = $sub ? (float) $sub['lng'] : round((float) $prov['lng'] - 0.0072, 6);
                $stay2Addr = $sub ? $sub['addr'] : "Khu nghỉ dưỡng sinh thái {$prov['hub']}, {$prov['short']}";
                $stay2Price = $sub ? 1350000 : (int) round($baseHotelPrice * 0.78);
                $hsImg1 = self::HOMESTAY_IMAGES[$idx % count(self::HOMESTAY_IMAGES)];
                $hsImg2 = self::HOMESTAY_IMAGES[($idx + 2) % count(self::HOMESTAY_IMAGES)];

                $stay2 = $this->upsertStayService(
                    provider: $provider,
                    categoryId: $sub ? $catHotel->id : $catHomestay->id,
                    locationId: $loc->id,
                    slug: "stb-34-retreat-{$prov['slug']}",
                    name: $stay2Name,
                    type: $sub ? 'hotel' : 'homestay',
                    basePrice: $stay2Price,
                    address: $stay2Addr,
                    lat: $stay2Lat,
                    lng: $stay2Lng,
                    description: "Không gian lưu trú ấm cúng mang đậm bản sắc {$prov['style']}, có sân vườn thư giãn, góc cafe chụp ảnh và hỗ trợ thuê xe/tư vấn ăn uống bản địa.",
                    amenities: ['Sân vườn xanh mát', 'Bếp chung & Khu BBQ', 'Wifi miễn phí', 'Điều hòa', 'Góc cafe sống ảo', 'Hỗ trợ thuê xe máy'],
                    includes: ['Bữa sáng nhẹ kiểu địa phương', 'Trà thảo mộc & nước lọc miễn phí', 'Sử dụng khu bếp chung & sân vườn BBQ', 'Hướng dẫn bản đồ ẩm thực bản địa'],
                    excludes: ['Nguyên liệu tiệc BBQ (có thể đặt trước)', 'Chi phí giặt ủi & đưa đón riêng'],
                    ratingAvg: round(4.7 + (($idx % 3) * 0.1), 1),
                    images: [$hsImg1, $hsImg2],
                    policyIds: $stayPolicyIds,
                    rooms: [
                        [
                            'name' => 'Phòng Garden Cozy Double (24m²)',
                            'rank' => 1,
                            'description' => 'Phòng ấm cúng nội thất gỗ tự nhiên nhìn ra vườn cây, phù hợp cặp đôi và khách du lịch tự túc.',
                            'base_price' => $stay2Price,
                            'total_rooms' => 8,
                            'capacity_adults' => 2,
                            'capacity_children' => 1,
                            'amenities' => ['Giường Queen gỗ sồi', 'Cửa sổ nhìn ra vườn', 'Máy lạnh', 'Phòng tắm riêng'],
                        ],
                        [
                            'name' => 'Bungalow Panorama Sân Hiêng (42m²)',
                            'rank' => 2,
                            'description' => 'Căn bungalow biệt lập có hiên gỗ uống trà, ghế xích đu và không gian riêng tư tuyệt đối.',
                            'base_price' => (int) round($stay2Price * 1.45),
                            'total_rooms' => 5,
                            'capacity_adults' => 3,
                            'capacity_children' => 1,
                            'amenities' => ['Hiên gỗ riêng', 'Bồn tắm ngâm thảo mộc', 'Loa Bluetooth', 'Minibar'],
                        ],
                        [
                            'name' => 'Căn Family Loft Nguyên Căn (68m²)',
                            'rank' => 3,
                            'description' => 'Căn 2 phòng ngủ + gác mái thoáng rộng dành cho nhóm bạn 4–6 người, có bếp nhỏ và bàn ăn ngoài trời.',
                            'base_price' => (int) round($stay2Price * 2.1),
                            'total_rooms' => 3,
                            'capacity_adults' => 6,
                            'capacity_children' => 2,
                            'amenities' => ['3 giường lớn', 'Bếp nấu ăn riêng', 'Sân BBQ riêng', 'Máy giặt'],
                        ],
                    ],
                );
                if ($stay2) {
                    $staysCreated++;
                }
            }
        }

        // 3. Seed thêm 10 NCC Tour Trải nghiệm & Phương tiện có chiều sâu (lịch trình ngày chi tiết, availability 30 ngày)
        $experienceSpecs = [
            [
                'slug' => 'ha-noi',
                'service_slug' => 'stb-34-tour-hanoi-old-quarter',
                'type' => 'tour',
                'cat' => $catTourCulture->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Hà Nội Heritage Walks & Culinary',
                'email' => 'tour.hanoi.heritage@stb.vn',
                'name' => 'Tour Phố Cổ Hà Nội – Văn Miếu – Trải Nghiệm Cà Phê Trứng & Phở Gia Truyền',
                'price' => 680000,
                'lat' => 21.0315,
                'lng' => 105.8505,
                'addr' => 'Số 1 Đinh Tiên Hoàng, Hoàn Kiếm, Hà Nội',
                'desc' => 'Hành trình 1 ngày khám phá chiều sâu văn hóa Thăng Long cùng hướng dẫn viên bản địa am hiểu lịch sử và ẩm thực 36 phố phường.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Sáng: Di sản Thăng Long & Chiều: Ẩm thực Phố Cổ', 'desc' => 'Tham quan Văn Miếu Quốc Tử Giám, Hoàng Thành Thăng Long, thưởng thức bún chả & cà phê trứng phố cổ.', 'activities' => ['08:00 Đón khách tại khu vực Hồ Gươm', '08:30 Tham quan Văn Miếu Quốc Tử Giám', '10:30 Khám phá Hoàng Thành Thăng Long', '12:00 Ăn trưa Bún Chả & Nem Cua Bể truyền thống', '14:00 Dạo 36 phố phường & thưởng thức Cà phê trứng']],
                ],
            ],
            [
                'slug' => 'quang-ninh',
                'service_slug' => 'stb-34-tour-halong-day-cruise',
                'type' => 'tour',
                'cat' => $catTourSea->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Hạ Long Emerald Day Cruises',
                'email' => 'tour.halong.cruise@stb.vn',
                'name' => 'Du Thuyền 5 Sao Trong Ngày Vịnh Hạ Long – Hang Sửng Sốt – Đảo Ti Tốp',
                'price' => 1290000,
                'lat' => 20.9498,
                'lng' => 107.0462,
                'addr' => 'Cảng tàu khách quốc tế Hạ Long, Bãi Cháy, Quảng Ninh',
                'desc' => 'Tuyến hành trình đẹp nhất Vịnh Hạ Long 6 tiếng trên du thuyền hiện đại, chèo kayak Hang Luồn và buffet hải sản cao cấp.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Hải trình Di sản 6 giờ trên Vịnh Hạ Long', 'desc' => 'Tham quan Hang Sửng Sốt, chèo kayak Hang Luồn, tắm biển & leo đỉnh Ti Tốp ngắm toàn cảnh vịnh.', 'activities' => ['08:30 Check-in Cảng tàu quốc tế Hạ Long', '10:15 Khám phá Hang Sửng Sốt kỳ vĩ', '11:45 Buffet hải sản trên du thuyền', '13:30 Chèo kayak / đò nan Hang Luồn', '14:45 Đảo Ti Tốp & tiệc trà hoàng hôn trên boong']],
                ],
            ],
            [
                'slug' => 'hai-phong',
                'service_slug' => 'stb-34-tour-lanha-catba',
                'type' => 'tour',
                'cat' => $catTourSea->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Cát Bà Lan Hạ Discovery',
                'email' => 'tour.catba.lanha@stb.vn',
                'name' => 'Tour Vịnh Lan Hạ – Làng Chài Cái Bèo – Chèo Kayak Hang Sáng Tối',
                'price' => 890000,
                'lat' => 20.7230,
                'lng' => 107.0580,
                'addr' => 'Bến Bèo, Thị trấn Cát Bà, Hải Phòng',
                'desc' => 'Khám phá vẻ đẹp hoang sơ của Vịnh Lan Hạ với hơn 300 hòn đảo đá vôi, chèo kayak qua vòm hang đá và tắm biển Bãi Ba Trái Đào.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Trọn ngày khám phá Vịnh Lan Hạ', 'desc' => 'Xuất phát từ Bến Bèo, đi qua làng chài cổ Cái Bèo, chèo kayak và tắm biển nước trong vắt.', 'activities' => ['08:00 Đón khách trung tâm Cát Bà ra Bến Bèo', '08:45 Ngắm Làng Chài Cái Bèo nghìn năm tuổi', '10:30 Chèo kayak Hang Sáng - Hang Tối', '12:00 Ăn trưa hải sản trên tàu', '14:00 Tắm biển & nhảy tàu tại Ba Trái Đào']],
                ],
            ],
            [
                'slug' => 'gia-lai',
                'service_slug' => 'stb-34-tour-quynhon-kyco-eogio',
                'type' => 'tour',
                'cat' => $catTourSea->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Quy Nhơn Blue Sea Tours',
                'email' => 'tour.quynhon.sea@stb.vn',
                'name' => 'Tour Cano Kỳ Co – Lặn San Hô Bãi Dứa – Check-in Eo Gió Quy Nhơn',
                'price' => 760000,
                'lat' => 13.7810,
                'lng' => 109.2310,
                'addr' => 'Xã Nhơn Lý, TP. Quy Nhơn, Gia Lai',
                'desc' => 'Trải nghiệm biển xanh hai màu tuyệt đẹp tại Kỳ Co, lặn ngắm san hô Bãi Dứa và đi dạo cung đường ven biển đẹp nhất miền Trung tại Eo Gió.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Biển đảo Kỳ Co – Eo Gió – Tịnh Xá Ngọc Hòa', 'desc' => 'Cano siêu tốc ra đảo Kỳ Co, lặn san hô, thưởng thức bữa trưa hải sản 8 món tại Nhơn Lý.', 'activities' => ['08:00 Xe đón tại khách sạn trung tâm Quy Nhơn', '09:00 Cano cao tốc ra Bãi Kỳ Co tắm biển', '10:45 Lặn ngắm san hô tự nhiên tại Bãi Dứa', '12:00 Ăn trưa hải sản tươi sống làng chài Nhơn Lý', '14:15 Tham quan Eo Gió & Tượng Phật Đôi Ngọc Hòa']],
                ],
            ],
            [
                'slug' => 'can-tho',
                'service_slug' => 'stb-34-tour-cantho-floating-market',
                'type' => 'tour',
                'cat' => $catTourCulture->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Mekong Sunrise Boat & Orchard',
                'email' => 'tour.cantho.mekong@stb.vn',
                'name' => 'Tour Bình Minh Chợ Nổi Cái Răng – Lò Hủ Tiếu – Vườn Trái Cây Cồn Sơn',
                'price' => 540000,
                'lat' => 10.0320,
                'lng' => 105.7885,
                'addr' => 'Bến tàu du lịch Ninh Kiều, Cần Thơ',
                'desc' => 'Hòa mình vào nhịp sống sông nước miền Tây từ bình minh trên Chợ nổi Cái Răng, ăn hủ tiếu lắc trên ghe và trải nghiệm làm bánh dân gian Cồn Sơn.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Bình minh Chợ nổi & Miệt vườn Cồn Sơn', 'desc' => 'Đi ghe gỗ ngắm bình minh chợ nổi, thưởng thức bữa sáng trên sông, tham quan lò hủ tiếu và vườn trái cây.', 'activities' => ['05:30 Xuất phát từ Bến Ninh Kiều đón bình minh', '06:15 Tham quan Chợ Nổi Cái Răng & ăn sáng trên sông', '08:00 Trải nghiệm làm hủ tiếu truyền thống', '09:30 Qua Cồn Sơn xem cá lóc bay & hái trái cây miệt vườn']],
                ],
            ],
            [
                'slug' => 'quang-tri',
                'service_slug' => 'stb-34-tour-phongnha-thienduong',
                'type' => 'tour',
                'cat' => $catTourNature->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Phong Nha Cave Expeditions',
                'email' => 'tour.phongnha.cave@stb.vn',
                'name' => 'Tour Khám Phá Động Thiên Đường & Động Phong Nha (Sông Son) Trong Ngày',
                'price' => 1150000,
                'lat' => 17.5890,
                'lng' => 106.2850,
                'addr' => 'Trung tâm du lịch Phong Nha, Quảng Trị',
                'desc' => 'Chiêm ngưỡng hệ thống thạch nhũ tráng lệ nhất châu Á tại Động Thiên Đường và ngồi thuyền rồng xuôi dòng sông Son vào lòng Động Phong Nha.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Hai tuyệt tác hang động Di sản Thế giới', 'desc' => 'Sáng khám phá Động Thiên Đường khô dài nhất châu Á, chiều thuyền rồng vào Động Phong Nha.', 'activities' => ['08:00 Đón khách tại Phong Nha / Đồng Hới', '09:00 Xe điện & tham quan 1km cầu gỗ Động Thiên Đường', '12:00 Ăn trưa đặc sản gà nướng chấm muối cheo', '13:45 Đi thuyền rồng sông Son khám phá Động Phong Nha']],
                ],
            ],
            [
                'slug' => 'quang-ngai',
                'service_slug' => 'stb-34-tour-mangden-pine-coffee',
                'type' => 'tour',
                'cat' => $catTourNature->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Măng Đen Highland Retreat Tours',
                'email' => 'tour.mangden.highland@stb.vn',
                'name' => 'Tour Săn Mây Măng Đen – Thác Pa Sỹ – Làng Du Lịch Kon Pring & Cà Phê Rừng',
                'price' => 690000,
                'lat' => 14.5975,
                'lng' => 108.2930,
                'addr' => 'Đường Võ Nguyên Giáp, Thị trấn Măng Đen, Quảng Ngãi',
                'desc' => 'Hành trình chữa lành giữa rừng thông nguyên sinh mát lạnh quanh năm, thưởng thức cơm lam gà nướng và cà phê rang xay tại nông trại.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Chữa lành giữa đại ngàn Măng Đen', 'desc' => 'Săn mây sớm, thác Pa Sỹ, Hồ Đăk Ke, chùa Khánh Lâm và nông trại cà phê hữu cơ.', 'activities' => ['05:45 Săn mây tại đường Trần Nhân Tông', '08:30 Tham quan Khu du lịch sinh thái Thác Pa Sỹ', '10:30 Viếng Chùa Khánh Lâm & dạo Hồ Đăk Ke', '12:00 Ăn trưa gà nướng cơm lam đặc sản', '14:30 Trải nghiệm pha chế cà phê tại farm bản địa']],
                ],
            ],
            [
                'slug' => 'tp-ho-chi-minh',
                'service_slug' => 'stb-34-tour-saigon-cu-chi',
                'type' => 'tour',
                'cat' => $catTourCulture->id,
                'bt' => $tourBt->id,
                'prov_name' => 'Saigon Urban & River Tours',
                'email' => 'tour.saigon.urban@stb.vn',
                'name' => 'Tour Địa Đạo Củ Chi & Khám Phá Kiến Trúc Di Sản Sài Gòn – Du Thuyền Sông Sài Gòn',
                'price' => 850000,
                'lat' => 10.7740,
                'lng' => 106.7040,
                'addr' => 'Bến Bạch Đằng, Quận 1, TP. Hồ Chí Minh',
                'desc' => 'Kết hợp hoàn hảo giữa di tích lịch sử Địa đạo Củ Chi buổi sáng và các công trình kiến trúc biểu tượng Dinh Độc Lập, Bưu điện Thành phố buổi chiều.',
                'schedules' => [
                    ['day' => 1, 'title' => 'Hành trình Lịch sử Củ Chi & Kiến trúc Sài Gòn', 'desc' => 'Khám phá hệ thống địa đạo huyền thoại và các biểu tượng trung tâm Quận 1.', 'activities' => ['07:45 Đón khách trung tâm Quận 1', '09:15 Tham quan Địa đạo Củ Chi & thưởng thức khoai mì', '12:30 Ăn trưa đặc sản Sài Gòn', '14:00 Tham quan Dinh Độc Lập, Nhà thờ Đức Bà & Bưu điện TP']],
                ],
            ],
            [
                'slug' => 'lam-dong',
                'service_slug' => 'stb-34-vehicle-muine-jeep',
                'type' => 'vehicle',
                'cat' => $catVehicle->id,
                'bt' => $vehicleBt->id,
                'prov_name' => 'Mũi Né Sunrise Jeep & Mobility',
                'email' => 'vehicle.muine.jeep@stb.vn',
                'name' => 'Thuê Xe Jeep Riêng Có Tài Xế Tham Quan Bàu Trắng – Đồi Cát Bay – Suối Tiên Mũi Né',
                'price' => 650000,
                'lat' => 10.9505,
                'lng' => 108.2855,
                'addr' => '118 Nguyễn Đình Chiểu, Mũi Né, Lâm Đồng',
                'desc' => 'Xe Jeep màu sắc nổi bật đón tận resort, tài xế kiêm hướng dẫn chụp ảnh nhiệt tình theo cung đường bình minh hoặc hoàng hôn 4.5 tiếng.',
                'schedules' => [],
            ],
            [
                'slug' => 'ha-noi',
                'service_slug' => 'stb-34-vehicle-hanoi-car7',
                'type' => 'vehicle',
                'cat' => $catVehicle->id,
                'bt' => $vehicleBt->id,
                'prov_name' => 'Thăng Long Touring Car Rental',
                'email' => 'vehicle.hanoi.car@stb.vn',
                'name' => 'Thuê Xe 7 Chỗ Riêng Có Tài Xế (Hà Nội ↔ Ninh Bình / Hạ Long / Tam Đảo)',
                'price' => 1450000,
                'lat' => 21.0260,
                'lng' => 105.8490,
                'addr' => '12 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội',
                'desc' => 'Xe 7 chỗ đời mới (Xpander / Innova Cross / Carnival) sạch sẽ, đưa đón tận khách sạn tại Hà Nội đi các điểm du lịch lân cận trong ngày.',
                'schedules' => [],
            ],
        ];

        $expCreated = 0;
        foreach ($experienceSpecs as $idx => $spec) {
            $loc = $locations->get($spec['slug']);
            if (! $loc) {
                continue;
            }
            $prov = $this->upsertProvider(
                email: $spec['email'],
                businessName: $spec['prov_name'],
                businessTypeId: $spec['bt'],
                phone: '0909'.str_pad((string) (200000 + $idx * 193), 6, '0', STR_PAD_LEFT),
                address: $spec['addr'],
                description: $spec['desc']
            );

            $isTour = $spec['type'] === 'tour';
            $svc = Service::updateOrCreate(
                ['slug' => $spec['service_slug']],
                [
                    'provider_id' => $prov->id,
                    'category_id' => $spec['cat'],
                    'location_id' => $loc->id,
                    'name' => $spec['name'],
                    'description' => $spec['desc'],
                    'type' => $spec['type'],
                    'status' => ServiceStatus::Active->value,
                    'base_price' => $spec['price'],
                    'price_unit' => $isTour ? 'person' : 'day',
                    'address' => $spec['addr'],
                    'latitude' => $spec['lat'],
                    'longitude' => $spec['lng'],
                    'amenities' => $isTour
                        ? ['Xe đưa đón đời mới', 'Hướng dẫn viên bản địa', 'Nước suối & khăn lạnh', 'Bảo hiểm du lịch']
                        : ['Xe đời mới máy lạnh', 'Giao nhận tận khách sạn', 'Hỗ trợ 24/7', 'Bảo hiểm hành khách'],
                    'includes' => $isTour
                        ? ['Vé tham quan theo chương trình', 'Bữa trưa đặc sản địa phương', 'Hướng dẫn viên suốt tuyến', 'Nước uống & bảo hiểm du lịch']
                        : ['Chi phí thuê xe theo khung giờ', 'Tài xế kinh nghiệm / Bảo hiểm cơ bản', 'Nước suối trên xe'],
                    'excludes' => $isTour
                        ? ['Đồ uống gọi thêm trong bữa ăn', 'Chi phí cá nhân & tiền tip tự nguyện', 'Thuế VAT (nếu xuất hóa đơn)']
                        : ['Phí cầu đường/bến bãi phát sinh ngoài tuyến', 'Chi phí ăn nghỉ tài xế nếu đi qua đêm'],
                    'rating_avg' => round(4.7 + (($idx % 3) * 0.1), 1),
                    'total_bookings' => 12 + ($idx * 5),
                ]
            );

            $imgPool = $isTour ? self::TOUR_IMAGES : self::VEHICLE_IMAGES;
            ServiceMedia::updateOrCreate(
                ['service_id' => $svc->id, 'sort_order' => 0],
                ['type' => 'image', 'url' => $imgPool[$idx % count($imgPool)], 'is_cover' => true]
            );

            $svc->policies()->sync($isTour ? $tourPolicyIds : $vehiclePolicyIds);

            if ($isTour) {
                foreach ($spec['schedules'] as $sch) {
                    ServiceSchedule::updateOrCreate(
                        ['service_id' => $svc->id, 'day_number' => $sch['day']],
                        [
                            'title' => $sch['title'],
                            'description' => $sch['desc'],
                            'activities' => $sch['activities'],
                        ]
                    );
                }

                // Mở bán lịch trống 30 ngày tới cho đặt chỗ thật
                for ($d = 0; $d < 30; $d++) {
                    $dt = now()->addDays($d)->format('Y-m-d');
                    ServiceAvailability::updateOrCreate(
                        ['service_id' => $svc->id, 'available_date' => $dt],
                        ['total_slots' => 24, 'booked_slots' => 0, 'price_override' => null, 'is_blocked' => false]
                    );
                }
            }
            $expCreated++;
        }

        $this->command?->info("Đã seed hoàn tất 34 tỉnh/thành: {$staysCreated} cơ sở lưu trú chi tiết (3 hạng phòng/cơ sở) + {$expCreated} dịch vụ Tour/Phương tiện!");
    }

    private function upsertProvider(
        string $email,
        string $businessName,
        int $businessTypeId,
        string $phone,
        string $address,
        string $description
    ): ProviderProfile {
        $user = User::firstOrCreate(
            ['email' => $email],
            [
                'password' => Hash::make(self::DEFAULT_PASSWORD),
                'role' => UserRole::Provider->value,
                'status' => UserStatus::Active->value,
                'social_active' => true,
            ]
        );

        return ProviderProfile::updateOrCreate(
            ['user_id' => $user->id],
            [
                'business_type_id' => $businessTypeId,
                'business_name' => $businessName,
                'representative_name' => 'Ban Quản Lý Đối Tác',
                'phone' => $phone,
                'address' => $address,
                'description' => $description,
                'status' => ProviderStatus::Approved->value,
                'approved_at' => now(),
            ]
        );
    }

    /**
     * @param  array<int, string>  $amenities
     * @param  array<int, string>  $includes
     * @param  array<int, string>  $excludes
     * @param  array<int, string>  $images
     * @param  array<int, int>  $policyIds
     * @param  array<int, array<string, mixed>>  $rooms
     */
    private function upsertStayService(
        ProviderProfile $provider,
        int $categoryId,
        int $locationId,
        string $slug,
        string $name,
        string $type,
        int $basePrice,
        string $address,
        float $lat,
        float $lng,
        string $description,
        array $amenities,
        array $includes,
        array $excludes,
        float $ratingAvg,
        array $images,
        array $policyIds,
        array $rooms
    ): Service {
        $service = Service::updateOrCreate(
            ['slug' => $slug],
            [
                'provider_id' => $provider->id,
                'category_id' => $categoryId,
                'location_id' => $locationId,
                'name' => $name,
                'description' => $description,
                'type' => $type,
                'status' => ServiceStatus::Active->value,
                'base_price' => $basePrice,
                'price_unit' => 'night',
                'address' => $address,
                'latitude' => $lat,
                'longitude' => $lng,
                'amenities' => $amenities,
                'includes' => $includes,
                'excludes' => $excludes,
                'rating_avg' => $ratingAvg,
                'total_bookings' => 18,
            ]
        );

        foreach ($images as $sortIdx => $url) {
            ServiceMedia::updateOrCreate(
                ['service_id' => $service->id, 'sort_order' => $sortIdx],
                ['type' => 'image', 'url' => $url, 'is_cover' => $sortIdx === 0]
            );
        }

        if ($policyIds !== []) {
            $service->policies()->sync($policyIds);
        }

        foreach ($rooms as $room) {
            HotelRoomType::updateOrCreate(
                ['service_id' => $service->id, 'name' => $room['name']],
                [
                    'rank' => $room['rank'],
                    'description' => $room['description'],
                    'base_price' => $room['base_price'],
                    'total_rooms' => $room['total_rooms'],
                    'inventory' => $room['total_rooms'],
                    'capacity_adults' => $room['capacity_adults'],
                    'capacity_children' => $room['capacity_children'],
                    'amenities' => $room['amenities'],
                    'images' => [$images[0]],
                    'status' => 'active',
                ]
            );
        }

        return $service;
    }

    private function backfillExistingServiceCoordinates(): void
    {
        $coordByLoc = [];
        foreach (self::PROVINCES_34 as $p) {
            $coordByLoc[$p['slug']] = [(float) $p['lat'], (float) $p['lng']];
        }
        $coordByLoc['hoi-an'] = [15.8801, 108.3380];
        $coordByLoc['da-lat'] = [11.9404, 108.4583];
        $coordByLoc['sa-pa'] = [22.3364, 103.8438];
        $coordByLoc['phu-quoc'] = [10.2270, 103.9630];
        $coordByLoc['nha-trang'] = [12.2388, 109.1967];

        $existing = Service::query()->with('location')->whereNull('latitude')->get();
        foreach ($existing as $idx => $svc) {
            $slug = $svc->location?->slug ?? 'da-nang';
            [$baseLat, $baseLng] = $coordByLoc[$slug] ?? [16.0544, 108.2022];
            $offset = (($idx % 5) - 2) * 0.0028;
            $svc->latitude = round($baseLat + $offset, 7);
            $svc->longitude = round($baseLng - $offset * 0.8, 7);
            $svc->save();
        }
    }
}

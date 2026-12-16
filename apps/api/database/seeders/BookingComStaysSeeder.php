<?php

namespace Database\Seeders;

use App\Enums\ServiceStatus;
use App\Models\Category;
use App\Models\HotelRoomType;
use App\Models\Location;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\ServiceInclusion;
use App\Models\ServiceMedia;
use App\Models\ServicePolicy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class BookingComStaysSeeder extends Seeder
{
    /**
     * Mapping 10 điểm đến từ kết quả Booking.com về đúng sub-location (điểm đến con)
     * và nhà cung cấp đại diện theo tỉnh tương ứng (tạo bởi Vietnam34ProvincesMarketplaceSeeder).
     */
    private const DESTINATIONS = [
        'Hanoi, Vietnam' => ['provider' => 'ha-noi', 'location' => 'ha-noi', 'label' => 'Hà Nội'],
        'Da Nang, Vietnam' => ['provider' => 'da-nang', 'location' => 'da-nang', 'label' => 'Đà Nẵng'],
        'Ho Chi Minh City, Vietnam' => ['provider' => 'tp-ho-chi-minh', 'location' => 'tp-ho-chi-minh', 'label' => 'TP. Hồ Chí Minh'],
        'Hue, Vietnam' => ['provider' => 'hue', 'location' => 'hue', 'label' => 'Huế'],
        'Nha Trang, Vietnam' => ['provider' => 'khanh-hoa', 'location' => 'nha-trang', 'label' => 'Nha Trang'],
        'Da Lat, Vietnam' => ['provider' => 'lam-dong', 'location' => 'da-lat', 'label' => 'Đà Lạt'],
        'Sa Pa, Vietnam' => ['provider' => 'lao-cai', 'location' => 'sa-pa', 'label' => 'Sa Pa'],
        'Ha Long, Vietnam' => ['provider' => 'quang-ninh', 'location' => 'vinh-ha-long', 'label' => 'Vịnh Hạ Long'],
        'Phu Quoc, Vietnam' => ['provider' => 'an-giang', 'location' => 'phu-quoc', 'label' => 'Phú Quốc'],
        'Hoi An, Vietnam' => ['provider' => 'da-nang', 'location' => 'hoi-an', 'label' => 'Hội An'],
    ];

    /**
     * Ánh xạ tiện nghi từ Booking.com (NFC) sang tên tiện nghi chuẩn trong AmenitySeeder
     * để khớp chính xác bộ lọc `services.amenities @> ?::jsonb`.
     */
    private const FACILITY_TO_CANONICAL_AMENITY = [
        'WiFi' => 'Wifi tốc độ cao miễn phí',
        'WiFi miễn phí' => 'Wifi tốc độ cao miễn phí',
        'Dịch vụ Internet' => 'Wifi tốc độ cao miễn phí',
        'Chỗ đỗ xe' => 'Bãi đậu xe miễn phí',
        'Chỗ đỗ xe miễn phí' => 'Bãi đậu xe miễn phí',
        'Dịch vụ đỗ xe cho khách' => 'Bãi đậu xe miễn phí',
        'Xe đưa đón sân bay' => 'Đưa đón sân bay / ga tàu',
        'Lễ tân 24 giờ' => 'Lễ tân & Hỗ trợ 24/7',
        'Cho phép mang theo vật nuôi' => 'Cho phép mang theo thú cưng',
        'Tiện nghi cho khách khuyết tật' => 'Hỗ trợ người khuyết tật',
        'Giữ hành lí' => 'Tủ giữ hành lý miễn phí',
        'Hồ bơi ngoài trời' => 'Hồ bơi vô cực ngoài trời',
        'Nhà hàng' => 'Nhà hàng & Quầy bar',
        'Quầy bar' => 'Nhà hàng & Quầy bar',
        'Phòng xông hơi' => 'Spa, Massage & Xông hơi',
        'Hiệu cắt tóc/làm đẹp' => 'Spa, Massage & Xông hơi',
        'Trung tâm thể dục' => 'Phòng tập Gym & Fitness',
        'Dịch vụ trông giữ trẻ em' => 'Khu vui chơi trẻ em',
        'Thang máy' => 'Thang máy hiện đại',
        'Tiện nghi BBQ' => 'Tiện nghi tiệc nướng BBQ',
        'Sân vườn' => 'Sân vườn & Góc check-in',
        'Sân thượng / hiên' => 'Sân vườn & Góc check-in',
        'Tiện nghi tổ chức hội họp/tiệc' => 'Phòng họp & Hội nghị',
        'Trung tâm dịch vụ doanh nhân' => 'Phòng họp & Hội nghị',
        'Giặt ủi' => 'Dịch vụ giặt ủi',
        'Giặt khô' => 'Dịch vụ giặt ủi',
        'Dịch vụ là (ủi)' => 'Dịch vụ giặt ủi',
    ];

    public function run(): void
    {
        $path = __DIR__.'/data/booking_com_stays.json';
        $groups = json_decode(file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);

        $categories = Category::whereIn('slug', [
            'khach-san-khu-nghi-duong',
            'homestay-villa-bungalow',
            'du-thuyen-the-thao-nuoc',
        ])->get()->keyBy('slug');

        $catHotel = $categories->get('khach-san-khu-nghi-duong');
        $catHomestay = $categories->get('homestay-villa-bungalow') ?? $catHotel;
        $catCruise = $categories->get('du-thuyen-the-thao-nuoc') ?? $catHotel;

        $allPolicies = ServicePolicy::all();
        $findPolicyId = static function (array $slugs, string $fallbackName) use ($allPolicies): ?int {
            foreach ($slugs as $slug) {
                $match = $allPolicies->firstWhere('slug', $slug);
                if ($match) {
                    return $match->id;
                }
            }

            return $allPolicies->firstWhere('name', $fallbackName)?->id;
        };

        $basePolicyIds = array_values(array_filter([
            $findPolicyId(['nhan-phong-14h-tra-phong-12h'], 'Nhận phòng từ 14:00 – Trả phòng trước 12:00'),
            $findPolicyId(['dat-coc-giu-cho-30'], 'Đặt cọc giữ chỗ 30% (Bảo vệ Escrow)'),
            $findPolicyId(['mien-phi-huy-phong-truoc-48-gio', 'cancellation-mien-phi-huy-phong-truoc-48-gio'], 'Miễn phí hủy phòng trước 48 giờ'),
            $findPolicyId(['check-in-nhanh-qr-code'], 'Check-in nhanh bằng mã QR Code trên ứng dụng'),
            $findPolicyId(['chinh-sach-tre-em-mien-phi-duoi-6', 'rules-chinh-sach-tre-em-mien-phi-tre-duoi-6-tuoi-ngu-chung'], 'Chính sách trẻ em: Miễn phí trẻ dưới 6 tuổi ngủ chung'),
            $findPolicyId(['khong-hut-thuoc'], 'Không hút thuốc trong phòng / không gian kín'),
        ]));

        $petAllowedPolicyId = $findPolicyId(
            ['cho-phep-mang-theo-thu-cung-co-phu-thu', 'rules-cho-phep-mang-theo-thu-cung-co-phu-thu-ve-sinh'],
            'Cho phép mang theo thú cưng (có phụ thu vệ sinh)'
        );
        $petDisallowedPolicyId = $findPolicyId(['khong-mang-theo-thu-cung'], 'Không mang theo thú cưng');

        $inclusionsByName = ServiceInclusion::where('kind', 'include')
            ->whereIn('name', [
                'Bữa sáng buffet / gọi món hằng ngày',
                'Trà, cà phê và 2 chai nước suối mỗi ngày',
                'Dọn phòng hằng ngày & thay khăn tắm',
                'Thuế VAT & Phí dịch vụ theo quy định',
                'Miễn phí hủy phòng trước 48 giờ',
            ])
            ->pluck('name')
            ->all();

        $defaultIncludes = array_values(array_intersect([
            'Trà, cà phê và 2 chai nước suối mỗi ngày',
            'Dọn phòng hằng ngày & thay khăn tắm',
            'Thuế VAT & Phí dịch vụ theo quy định',
            'Miễn phí hủy phòng trước 48 giờ',
        ], $inclusionsByName));

        $breakfastIncludeName = in_array('Bữa sáng buffet / gọi món hằng ngày', $inclusionsByName, true)
            ? 'Bữa sáng buffet / gọi món hằng ngày'
            : null;

        $defaultExcludes = ServiceInclusion::where('kind', 'exclude')
            ->whereIn('name', [
                'Chi phí cá nhân (giặt ủi, điện thoại, minibar)',
                'Phụ thu nhận phòng sớm hoặc trả phòng muộn',
                'Chi phí đưa đón sân bay ngoài khung giờ quy định',
            ])
            ->pluck('name')
            ->all();

        if ($defaultIncludes === []) {
            $defaultIncludes = [
                'Trà, cà phê và 2 chai nước suối mỗi ngày',
                'Dọn phòng hằng ngày & thay khăn tắm',
                'Thuế VAT & Phí dịch vụ theo quy định',
            ];
        }

        if ($defaultExcludes === []) {
            $defaultExcludes = [
                'Chi phí cá nhân (giặt ủi, điện thoại, minibar)',
                'Phụ thu nhận phòng sớm hoặc trả phòng muộn',
            ];
        }

        $synced = 0;
        foreach ($groups as $group) {
            $destination = self::DESTINATIONS[$group['place']] ?? null;
            if (! $destination) {
                continue;
            }

            $provider = ProviderProfile::whereHas(
                'user',
                fn ($query) => $query->where('email', "stay.{$destination['provider']}@stb.vn")
            )->first();

            $location = Location::where('slug', $destination['location'])->first()
                ?? Location::where('slug', $destination['provider'])->first();

            if (! $provider || ! $location) {
                $this->command?->warn("Bỏ qua {$group['place']}: không tìm thấy provider/location tương ứng; hãy chạy LocationSeeder và Vietnam34ProvincesMarketplaceSeeder trước.");

                continue;
            }

            foreach ($group['stays'] as $stay) {
                if (empty($stay['id']) || empty($stay['name']) || empty($stay['price']) || empty($stay['lat']) || empty($stay['lng'])) {
                    continue;
                }

                $stayName = $this->normalizeText((string) $stay['name']);
                $stayTypeRaw = $this->normalizeText((string) ($stay['type'] ?? 'Khách sạn'));
                $address = $this->normalizeText((string) ($stay['address'] ?? $destination['label']));
                $rawFacilities = array_map(
                    fn ($f) => $this->normalizeText((string) $f),
                    $stay['facilities'] ?? []
                );

                [$serviceType, $categoryId, $kind] = $this->resolveClassification(
                    $stayTypeRaw,
                    $catHotel?->id,
                    $catHomestay?->id,
                    $catCruise?->id
                );

                $amenities = $this->mapAmenities($rawFacilities);
                $allowsPets = in_array('Cho phép mang theo thú cưng', $amenities, true);

                $includes = $defaultIncludes;
                if ($breakfastIncludeName !== null && (
                    $kind === 'cruise'
                    || $stayTypeRaw === 'Resort'
                    || in_array('Bữa sáng tại phòng', $rawFacilities, true)
                )) {
                    array_unshift($includes, $breakfastIncludeName);
                    $includes = array_values(array_unique($includes));
                }

                // Quy đổi thang điểm 10 của Booking.com về thang 5 sao chuẩn của hệ thống
                $ratingAvg = isset($stay['rating']) && is_numeric($stay['rating'])
                    ? min(5.0, max(0.0, round(((float) $stay['rating']) / 2, 1)))
                    : 0.0;

                $basePrice = (int) round((float) $stay['price']);
                $reviewCount = (int) ($stay['reviews'] ?? 0);
                $estimatedBookings = $reviewCount > 0 ? min(45, max(3, intdiv($reviewCount, 45))) : 0;

                $slug = 'bookingcom-'.$stay['id'].'-'.Str::slug($stayName);
                $description = $this->buildDescription(
                    $stayName,
                    $stayTypeRaw,
                    $kind,
                    $address,
                    $destination['label'],
                    $amenities
                );

                $service = Service::updateOrCreate(
                    ['slug' => $slug],
                    [
                        'provider_id' => $provider->id,
                        'category_id' => $categoryId,
                        'location_id' => $location->id,
                        'name' => $stayName,
                        'description' => $description,
                        'type' => $serviceType,
                        'status' => ServiceStatus::Active->value,
                        'base_price' => $basePrice,
                        'price_unit' => 'night',
                        'address' => $address,
                        'latitude' => (float) $stay['lat'],
                        'longitude' => (float) $stay['lng'],
                        'amenities' => $amenities,
                        'includes' => $includes,
                        'excludes' => $defaultExcludes,
                        'rating_avg' => $ratingAvg,
                        'total_bookings' => $estimatedBookings,
                    ]
                );

                $coverUrl = ! empty($stay['photo']) ? (string) $stay['photo'] : null;
                if ($coverUrl !== null) {
                    ServiceMedia::updateOrCreate(
                        ['service_id' => $service->id, 'sort_order' => 0],
                        ['url' => $coverUrl, 'type' => 'image', 'is_cover' => true]
                    );
                }

                // Dọn hạng phòng mẫu cũ nếu đã từng chạy phiên bản seeder trước đó
                HotelRoomType::where('service_id', $service->id)
                    ->where('name', 'Phòng lưu trú tham khảo – 2 khách')
                    ->delete();

                foreach ($this->buildRoomTypes($kind, $basePrice, $destination['label'], $coverUrl) as $room) {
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
                            'images' => $room['images'],
                            'status' => 'active',
                        ]
                    );
                }

                $policyIds = $basePolicyIds;
                if ($allowsPets && $petAllowedPolicyId !== null) {
                    $policyIds[] = $petAllowedPolicyId;
                } elseif (! $allowsPets && $petDisallowedPolicyId !== null) {
                    $policyIds[] = $petDisallowedPolicyId;
                }

                if ($policyIds !== []) {
                    $service->policies()->sync(array_values(array_unique($policyIds)));
                }

                $synced++;
            }
        }

        $this->command?->info("Đã đồng bộ {$synced} cơ sở lưu trú (thang 5 sao, NFC, sub-location, 3 hạng phòng/cơ sở) tại 10 điểm đến Việt Nam.");
    }

    private function normalizeText(string $value): string
    {
        $trimmed = trim($value);
        if (class_exists(\Normalizer::class)) {
            $normalized = \Normalizer::normalize($trimmed, \Normalizer::FORM_C);
            if ($normalized !== false) {
                return $normalized;
            }
        }

        return $trimmed;
    }

    /**
     * @return array{0: string, 1: ?int, 2: string}
     */
    private function resolveClassification(string $rawType, ?int $catHotelId, ?int $catHomestayId, ?int $catCruiseId): array
    {
        if (in_array($rawType, ['Các du thuyền', 'Thuyền'], true)) {
            return ['hotel', $catCruiseId ?? $catHotelId, 'cruise'];
        }

        if (in_array($rawType, ['Chỗ nghỉ nhà dân', 'Nhà nghỉ B&B', 'Homestay', 'Căn hộ', 'Nhà nghỉ giữa thiên nhiên'], true)) {
            return ['homestay', $catHomestayId ?? $catHotelId, 'homestay'];
        }

        return ['hotel', $catHotelId, 'hotel'];
    }

    /**
     * @param  array<int, string>  $rawFacilities
     * @return array<int, string>
     */
    private function mapAmenities(array $rawFacilities): array
    {
        $canonical = ['Wifi tốc độ cao miễn phí'];
        $extras = [];

        foreach ($rawFacilities as $facility) {
            if ($facility === '') {
                continue;
            }

            if (isset(self::FACILITY_TO_CANONICAL_AMENITY[$facility])) {
                $canonical[] = self::FACILITY_TO_CANONICAL_AMENITY[$facility];
            } else {
                $extras[] = $facility;
            }
        }

        return array_slice(array_values(array_unique(array_merge($canonical, $extras))), 0, 14);
    }

    /**
     * @param  array<int, string>  $amenities
     */
    private function buildDescription(
        string $name,
        string $rawType,
        string $kind,
        string $address,
        string $destinationLabel,
        array $amenities
    ): string {
        $highlights = implode(', ', array_slice($amenities, 0, 4));
        $locationClause = stripos($address, $destinationLabel) !== false
            ? $address
            : "{$address}, {$destinationLabel}";

        if ($kind === 'cruise') {
            return "{$name} là hành trình nghỉ dưỡng du thuyền trên {$destinationLabel} (xuất phát tại {$locationClause}). Du thuyền trang bị cabin tiện nghi ngắm vịnh cùng các dịch vụ nổi bật như {$highlights}, phù hợp cho cặp đôi, gia đình và nhóm bạn trải nghiệm đêm trên vịnh.";
        }

        if ($kind === 'homestay') {
            return "{$name} ({$rawType}) tọa lạc tại {$locationClause}, mang đến không gian lưu trú ấm cúng, riêng tư và thuận tiện khám phá các điểm tham quan, ẩm thực đặc trưng tại {$destinationLabel}. Cơ sở cung cấp các tiện nghi nổi bật gồm {$highlights}.";
        }

        return "{$name} ({$rawType}) tọa lạc tại {$locationClause}, vị trí thuận tiện di chuyển tới trung tâm và các điểm du lịch nổi tiếng của {$destinationLabel}. Cơ sở lưu trú được trang bị đầy đủ tiện nghi hiện đại như {$highlights}, đáp ứng tốt cả nhu cầu nghỉ dưỡng lẫn công tác.";
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function buildRoomTypes(string $kind, int $basePrice, string $destinationLabel, ?string $coverUrl): array
    {
        $images = $coverUrl !== null ? [$coverUrl] : [];
        $roundPrice = static fn (float $value): int => (int) (round($value / 1000) * 1000);

        $tier1Price = max(100000, $roundPrice($basePrice));
        $tier2Price = max($tier1Price + 100000, $roundPrice($basePrice * 1.32));
        $tier3Price = max($tier2Price + 150000, $roundPrice($basePrice * 1.78));

        if ($kind === 'cruise') {
            return [
                [
                    'name' => 'Cabin Deluxe Cửa Sổ Ngắm Vịnh (28m²)',
                    'rank' => 'standard',
                    'description' => "Cabin tiêu chuẩn hướng vịnh {$destinationLabel} với 1 giường đôi hoặc 2 giường đơn, cửa kính lớn đón ánh sáng tự nhiên và phòng tắm riêng.",
                    'base_price' => $tier1Price,
                    'total_rooms' => 8,
                    'capacity_adults' => 2,
                    'capacity_children' => 1,
                    'amenities' => [
                        'Điều hòa 2 chiều',
                        'Wifi riêng tốc độ cao',
                        'Vòi sen nước nóng & Đồ vệ sinh',
                        'Nước suối đóng chai miễn phí mỗi ngày',
                    ],
                    'images' => $images,
                ],
                [
                    'name' => 'Cabin Executive Ban Công Riêng (36m²)',
                    'rank' => 'deluxe',
                    'description' => "Cabin rộng rãi có ban công riêng hướng toàn cảnh {$destinationLabel}, ghế thư giãn và bồn tắm nằm ngắm biển.",
                    'base_price' => $tier2Price,
                    'total_rooms' => 6,
                    'capacity_adults' => 2,
                    'capacity_children' => 2,
                    'amenities' => [
                        'Điều hòa 2 chiều',
                        'Ban công / Cửa sổ view thoáng',
                        'Bồn tắm nằm sang trọng',
                        'Tủ lạnh mini / Minibar',
                        'Ấm đun siêu tốc & Trà, cà phê',
                    ],
                    'images' => $images,
                ],
                [
                    'name' => 'Suite Gia Đình Toàn Cảnh Vịnh (52m²)',
                    'rank' => 'suite',
                    'description' => 'Không gian thượng hạng dành cho gia đình hoặc nhóm 4 khách với boong ngắm cảnh riêng, khu tiếp khách và tiện nghi cao cấp.',
                    'base_price' => $tier3Price,
                    'total_rooms' => 4,
                    'capacity_adults' => 4,
                    'capacity_children' => 2,
                    'amenities' => [
                        'Điều hòa 2 chiều',
                        'Ban công / Cửa sổ view thoáng',
                        'Bồn tắm nằm sang trọng',
                        'Smart TV màn hình phẳng (Netflix)',
                        'Áo choàng tắm & Dép đi trong phòng',
                    ],
                    'images' => $images,
                ],
            ];
        }

        if ($kind === 'homestay') {
            return [
                [
                    'name' => 'Phòng Tiêu Chuẩn Ấm Cúng (24m²)',
                    'rank' => 'standard',
                    'description' => "Phòng thiết kế tối giản, tràn ngập ánh sáng tự nhiên với 1 giường Queen và khu vệ sinh khép kín tiện nghi tại {$destinationLabel}.",
                    'base_price' => $tier1Price,
                    'total_rooms' => 6,
                    'capacity_adults' => 2,
                    'capacity_children' => 1,
                    'amenities' => [
                        'Điều hòa 2 chiều',
                        'Wifi riêng tốc độ cao',
                        'Vòi sen nước nóng & Đồ vệ sinh',
                        'Máy sấy tóc',
                    ],
                    'images' => $images,
                ],
                [
                    'name' => 'Studio Ban Công / Bếp Nhỏ (34m²)',
                    'rank' => 'deluxe',
                    'description' => 'Không gian mở có ban công thoáng mát, bàn trà thư giãn và khu bếp nhỏ tiện lợi cho kỳ nghỉ dài ngày.',
                    'base_price' => $tier2Price,
                    'total_rooms' => 4,
                    'capacity_adults' => 2,
                    'capacity_children' => 2,
                    'amenities' => [
                        'Điều hòa 2 chiều',
                        'Wifi riêng tốc độ cao',
                        'Ban công / Cửa sổ view thoáng',
                        'Smart TV màn hình phẳng (Netflix)',
                        'Bếp từ & Dụng cụ nấu ăn đầy đủ',
                    ],
                    'images' => $images,
                ],
                [
                    'name' => 'Căn Hộ / Phòng Gia Đình 2 Giường Lớn (50m²)',
                    'rank' => 'suite',
                    'description' => 'Phù hợp cho nhóm bạn hoặc gia đình 4 người với 2 giường lớn, khu sinh hoạt chung và đầy đủ tiện nghi sinh hoạt.',
                    'base_price' => $tier3Price,
                    'total_rooms' => 3,
                    'capacity_adults' => 4,
                    'capacity_children' => 2,
                    'amenities' => [
                        'Điều hòa 2 chiều',
                        'Wifi riêng tốc độ cao',
                        'Smart TV màn hình phẳng (Netflix)',
                        'Bếp từ & Dụng cụ nấu ăn đầy đủ',
                        'Máy giặt riêng trong phòng',
                    ],
                    'images' => $images,
                ],
            ];
        }

        return [
            [
                'name' => 'Phòng Standard / Superior 2 Khách (26m²)',
                'rank' => 'standard',
                'description' => "Phòng tiêu chuẩn với 1 giường Queen hoặc 2 giường đơn, cách âm tốt, bàn làm việc và phòng tắm vòi sen nóng lạnh tại {$destinationLabel}.",
                'base_price' => $tier1Price,
                'total_rooms' => 10,
                'capacity_adults' => 2,
                'capacity_children' => 1,
                'amenities' => [
                    'Điều hòa 2 chiều',
                    'Wifi riêng tốc độ cao',
                    'Smart TV màn hình phẳng (Netflix)',
                    'Vòi sen nước nóng & Đồ vệ sinh',
                    'Máy sấy tóc',
                ],
                'images' => $images,
            ],
            [
                'name' => 'Phòng Deluxe Cửa Sổ Lớn / Ban Công (34m²)',
                'rank' => 'deluxe',
                'description' => "Không gian rộng rãi với giường King, cửa sổ toàn cảnh hoặc ban công hướng khu vực trung tâm {$destinationLabel} và minibar đầy đủ.",
                'base_price' => $tier2Price,
                'total_rooms' => 8,
                'capacity_adults' => 2,
                'capacity_children' => 2,
                'amenities' => [
                    'Điều hòa 2 chiều',
                    'Wifi riêng tốc độ cao',
                    'Ban công / Cửa sổ view thoáng',
                    'Tủ lạnh mini / Minibar',
                    'Ấm đun siêu tốc & Trà, cà phê',
                    'Két sắt an toàn điện tử',
                ],
                'images' => $images,
            ],
            [
                'name' => 'Phòng Family Suite 4 Khách (54m²)',
                'rank' => 'suite',
                'description' => 'Hạng phòng cao cấp dành cho gia đình hoặc nhóm 4 khách với 2 giường lớn, khu vực tiếp khách riêng biệt và bồn tắm nằm thư giãn.',
                'base_price' => $tier3Price,
                'total_rooms' => 5,
                'capacity_adults' => 4,
                'capacity_children' => 2,
                'amenities' => [
                    'Điều hòa 2 chiều',
                    'Wifi riêng tốc độ cao',
                    'Smart TV màn hình phẳng (Netflix)',
                    'Bồn tắm nằm sang trọng',
                    'Ban công / Cửa sổ view thoáng',
                    'Áo choàng tắm & Dép đi trong phòng',
                ],
                'images' => $images,
            ],
        ];
    }
}

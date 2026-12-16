<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\SocialProfile;
use App\Models\TouristProfile;
use App\Models\User;
use App\Models\Wallet;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class RichTouristsSeeder extends Seeder
{
    public const TOURIST_COUNT = 100;

    private const DEFAULT_PASSWORD = 'Password@123';

    /** @var array<int, string> */
    private const LAST_NAMES = [
        'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng',
        'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Đinh', 'Đoàn', 'Trịnh', 'Lâm',
    ];

    /** @var array<int, string> */
    private const MIDDLE_FEMALE = [
        'Thị', 'Ngọc', 'Minh', 'Khánh', 'Phương', 'Thanh', 'Thu', 'Hoài', 'Bích', 'Thảo',
    ];

    /** @var array<int, string> */
    private const FIRST_FEMALE = [
        'Anh', 'Linh', 'Hương', 'Trang', 'Vy', 'Nhi', 'Thư', 'My', 'Ngân', 'Quỳnh',
        'Châu', 'Hà', 'Mai', 'Tâm', 'Yến', 'Giang', 'Hân', 'Ly', 'Oanh', 'Trâm',
    ];

    /** @var array<int, string> */
    private const MIDDLE_MALE = [
        'Văn', 'Quốc', 'Minh', 'Hoàng', 'Đức', 'Gia', 'Tuấn', 'Quang', 'Hữu', 'Thành',
    ];

    /** @var array<int, string> */
    private const FIRST_MALE = [
        'Huy', 'Khang', 'Dũng', 'Nam', 'Khoa', 'Long', 'Phúc', 'Quân', 'Bảo', 'Đạt',
        'Hải', 'Kiên', 'Lộc', 'Nghĩa', 'Phong', 'Sơn', 'Thịnh', 'Tùng', 'Vinh', 'Cường',
    ];

    /** @var array<int, string> */
    private const BIOS = [
        'Đam mê xê dịch khắp 34 tỉnh thành Việt Nam. Thích săn mây, cà phê sáng và review chỗ ở chân thật.',
        'Travel blogger tự do · Yêu biển đảo miền Trung, homestay xanh mát và ẩm thực địa phương.',
        'Cuối tuần là xách balo lên và đi! Lưu lại hành trình đẹp cùng hội bạn thân.',
        'Tín đồ nghỉ dưỡng boutique hotel & resort ven biển. Chia sẻ kinh nghiệm du lịch tự túc tiết kiệm.',
        'Mê chụp ảnh đường phố, phố cổ Hội An, Đà Lạt mù sương và những cung đường đèo Tây Bắc.',
        'Đi để trải nghiệm văn hóa, ẩm thực và kết nối những người bạn chung đam mê du lịch.',
        'Hay đi công tác kết hợp nghỉ dưỡng · Luôn tìm kiếm khách sạn trung tâm tiện nghi và yên tĩnh.',
        'Người yêu thiên nhiên, trekking nhẹ nhàng, lặn ngắm san hô và camping cuối tuần.',
    ];

    /** @var array<int, string> */
    private const AVATARS = [
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80',
        'https://images.unsplash.com/photo-1552058544-f2b08422138a?auto=format&fit=crop&w=300&q=80',
    ];

    /** @var array<int, string> */
    private const COVERS = [
        'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1504457047772-27faf1c00561?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=80',
    ];

    public function run(): void
    {
        $passwordHash = Hash::make(self::DEFAULT_PASSWORD);
        $now = Carbon::now();

        // Phân bổ 100 du khách theo đường cong tăng trưởng (8 người năm 2025, 92 người trải đều 12 tháng 2026, 14 người trong 7 ngày gần nhất)
        $monthlyTargets = [
            ['year' => 2025, 'month' => 9, 'count' => 2],
            ['year' => 2025, 'month' => 10, 'count' => 2],
            ['year' => 2025, 'month' => 11, 'count' => 2],
            ['year' => 2025, 'month' => 12, 'count' => 2],
            ['year' => 2026, 'month' => 1, 'count' => 4],
            ['year' => 2026, 'month' => 2, 'count' => 4],
            ['year' => 2026, 'month' => 3, 'count' => 5],
            ['year' => 2026, 'month' => 4, 'count' => 6],
            ['year' => 2026, 'month' => 5, 'count' => 6],
            ['year' => 2026, 'month' => 6, 'count' => 7],
            ['year' => 2026, 'month' => 7, 'count' => 8],
            ['year' => 2026, 'month' => 8, 'count' => 8],
            ['year' => 2026, 'month' => 9, 'count' => 9],
            ['year' => 2026, 'month' => 10, 'count' => 10],
            ['year' => 2026, 'month' => 11, 'count' => 11],
            ['year' => 2026, 'month' => 12, 'count' => 14],
        ];

        $timestamps = [];
        $slotIndex = 0;
        foreach ($monthlyTargets as $bucket) {
            for ($k = 0; $k < $bucket['count']; $k++) {
                $slotIndex++;
                if ($bucket['year'] === 2026 && $bucket['month'] === 12) {
                    // Phân bổ đều trong 16 ngày đầu tháng 12, dày trong 7 ngày gần nhất
                    $day = $k < 10 ? max(1, $now->day - ($k % 7)) : max(1, min($now->day, ($k * 2) % 15 + 1));
                } else {
                    $maxDay = Carbon::create($bucket['year'], $bucket['month'], 1)->daysInMonth;
                    $day = (($slotIndex * 7 + $k * 3) % $maxDay) + 1;
                }
                $hour = ($slotIndex * 5) % 22 + 1;
                $minute = ($slotIndex * 13) % 60;
                $dt = Carbon::create($bucket['year'], $bucket['month'], $day, $hour, $minute, 0);
                if ($dt->greaterThan($now)) {
                    $dt = $now->copy()->subHours(($slotIndex % 18) + 1);
                }
                $timestamps[] = $dt;
            }
        }

        $synced = 0;
        for ($i = 1; $i <= self::TOURIST_COUNT; $i++) {
            $email = sprintf('tourist.%03d@stb.vn', $i);
            $isFemale = $i % 2 === 1;

            $last = self::LAST_NAMES[($i * 3) % count(self::LAST_NAMES)];
            $middle = $isFemale
                ? self::MIDDLE_FEMALE[($i * 7) % count(self::MIDDLE_FEMALE)]
                : self::MIDDLE_MALE[($i * 7) % count(self::MIDDLE_MALE)];
            $first = $isFemale
                ? self::FIRST_FEMALE[($i * 5 + 2) % count(self::FIRST_FEMALE)]
                : self::FIRST_MALE[($i * 5 + 2) % count(self::FIRST_MALE)];

            $fullName = "{$last} {$middle} {$first}";
            $username = Str::slug("{$first}_{$last}_".sprintf('%03d', $i), '_');
            $phone = '09'.str_pad((string) (12000000 + $i * 7919), 8, '0', STR_PAD_LEFT);
            $dob = Carbon::create(1990 + ($i % 14), (($i * 3) % 12) + 1, (($i * 5) % 27) + 1)->toDateString();
            $createdAt = $timestamps[$i - 1] ?? $now->copy()->subDays($i);

            $user = User::where('email', $email)->first();
            if (! $user) {
                $user = new User;
                $user->email = $email;
                $user->password = $passwordHash;
                $user->role = UserRole::Tourist->value;
                $user->status = UserStatus::Active->value;
                $user->social_active = true;
                $user->created_at = $createdAt;
                $user->save();
            } else {
                DB::table('users')->where('id', $user->id)->update([
                    'role' => UserRole::Tourist->value,
                    'status' => UserStatus::Active->value,
                    'social_active' => true,
                    'created_at' => $createdAt,
                ]);
            }

            TouristProfile::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'name' => $fullName,
                    'phone_number' => $phone,
                    'gender' => $isFemale ? 'female' : 'male',
                    'date_of_birth' => $dob,
                ]
            );

            SocialProfile::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'username' => $username,
                    'display_name' => $fullName,
                    'bio' => self::BIOS[$i % count(self::BIOS)],
                    'avatar_url' => self::AVATARS[$i % count(self::AVATARS)],
                    'cover_photo_url' => self::COVERS[$i % count(self::COVERS)],
                    'is_verified' => $i <= 12,
                ]
            );

            Wallet::firstOrCreate(
                ['user_id' => $user->id],
                [
                    'balance' => (2 + ($i % 14)) * 1000000,
                    'locked_balance' => 0,
                    'currency' => 'VND',
                ]
            );

            $synced++;
        }

        $this->command?->info("Đã đồng bộ {$synced} tài khoản du khách (tourist.001@stb.vn → tourist.100@stb.vn) kèm hồ sơ & ví.");
    }
}

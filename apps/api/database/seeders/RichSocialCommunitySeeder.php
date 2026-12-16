<?php

namespace Database\Seeders;

use App\Enums\ServiceStatus;
use App\Models\Post;
use App\Models\Service;
use App\Models\Tag;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RichSocialCommunitySeeder extends Seeder
{
    public const TOTAL_POSTS = 100;

    /** @var array<int, array{name: string, display_name: string, type: string}> */
    private const TAG_SPECS = [
        ['name' => 'hanoi', 'display_name' => '#HaNoi', 'type' => 'location'],
        ['name' => 'danang', 'display_name' => '#DaNang', 'type' => 'location'],
        ['name' => 'hoian', 'display_name' => '#HoiAn', 'type' => 'location'],
        ['name' => 'phuquoc', 'display_name' => '#PhuQuoc', 'type' => 'location'],
        ['name' => 'dalat', 'display_name' => '#DaLat', 'type' => 'location'],
        ['name' => 'sapa', 'display_name' => '#SaPa', 'type' => 'location'],
        ['name' => 'halong', 'display_name' => '#HaLong', 'type' => 'location'],
        ['name' => 'nhatrang', 'display_name' => '#NhaTrang', 'type' => 'location'],
        ['name' => 'hue', 'display_name' => '#Hue', 'type' => 'location'],
        ['name' => 'saigon', 'display_name' => '#SaiGon', 'type' => 'location'],
        ['name' => 'reviewkhachsan', 'display_name' => '#ReviewKhachSan', 'type' => 'category'],
        ['name' => 'homestaydep', 'display_name' => '#HomestayDep', 'type' => 'category'],
        ['name' => 'foodtour', 'display_name' => '#FoodTour', 'type' => 'activity'],
        ['name' => 'checkinvietnam', 'display_name' => '#CheckInVietNam', 'type' => 'general'],
        ['name' => 'dulichtutuc', 'display_name' => '#DuLichTuTuc', 'type' => 'general'],
        ['name' => 'sanmay', 'display_name' => '#SanMay', 'type' => 'activity'],
        ['name' => 'biendao', 'display_name' => '#BienDao', 'type' => 'activity'],
        ['name' => 'duthuyen', 'display_name' => '#DuThuyen', 'type' => 'category'],
        ['name' => 'kinhnghiemdulich', 'display_name' => '#KinhNghiemDuLich', 'type' => 'general'],
        ['name' => 'angiodau', 'display_name' => '#AnGiODau', 'type' => 'activity'],
    ];

    /** @var array<int, string> */
    private const TRAVEL_GALLERY = [
        'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1504457047772-27faf1c00561?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=80',
    ];

    /** @var array<int, string> */
    private const ROOT_COMMENTS = [
        'Nhìn ảnh mê quá bạn ơi! Lưu ngay vào danh sách cho chuyến đi tháng sau 😍',
        'Chỗ này mình mới ghé đợt trước, công nhận view sáng sớm đẹp xuất sắc luôn!',
        'Cho mình xin giá phòng dịp cuối tuần với ạ, đặt trực tiếp trên app có mã giảm giá không bạn?',
        'Review có tâm quá! Cảm ơn bạn đã gắn thẻ dịch vụ để tụi mình bấm vào xem lịch phòng luôn.',
        'Mùa này thời tiết ở đây siêu thích luôn, đi cùng nhóm bạn hay gia đình đều hợp.',
        'Góc chụp đẹp thật sự, bữa sáng ở đây có nhiều món đặc sản địa phương không bạn?',
        'Đúng chuẩn chỗ mình đang tìm cho kỳ nghỉ Noel & năm mới! Cảm ơn chia sẻ của bạn nhiều nhé.',
        'Điểm cộng là check-in QR nhanh gọn, không phải chờ đợi lâu ở sảnh.',
        'Đẹp xỉu luôn, nhìn là muốn xách balo lên đi liền ngay cuối tuần này!',
        'Mình vừa lưu bài này lại, cuối tháng có chuyến công tác kết hợp nghỉ dưỡng sẽ ghé thử.',
    ];

    /** @var array<int, string> */
    private const REPLY_COMMENTS = [
        'Cảm ơn bạn nhiều nha! Bạn bấm vào thẻ dịch vụ bên dưới bài viết rồi nhập mã NOEL2026 là được giảm thêm 15% đó.',
        'Cuối tuần nên đặt sớm trước 3–5 ngày để chọn được phòng ban công view đẹp nhất nhé bạn!',
        'Bữa sáng đa dạng lắm bạn ơi, có cả phở/bún đặc sản địa phương và bánh ngọt nóng hổi.',
        'Đi mùa này trời mát dễ chịu cực kỳ, chúc bạn có chuyến đi thật nhiều ảnh đẹp nhé!',
    ];

    /** @var array<int, string> */
    private const SHARE_PLATFORMS = ['internal', 'facebook', 'zalo', 'copy_link'];

    public function run(): void
    {
        $now = Carbon::now();

        $tourists = User::query()
            ->where('email', 'like', 'tourist.%@stb.vn')
            ->orderBy('id')
            ->get(['id', 'email']);

        if ($tourists->isEmpty()) {
            $this->command?->warn('Chưa có du khách từ RichTouristsSeeder.');

            return;
        }

        // 1. Tạo 20 hashtags chuẩn
        $tagsByName = [];
        foreach (self::TAG_SPECS as $spec) {
            $tag = Tag::updateOrCreate(
                ['name' => $spec['name']],
                [
                    'display_name' => $spec['display_name'],
                    'type' => $spec['type'],
                ]
            );
            $tagsByName[$spec['name']] = $tag;
        }

        // 2. Lấy toàn bộ dịch vụ active (kèm location + coverMedia) để gắn thẻ thực tế
        $services = Service::query()
            ->where('status', ServiceStatus::Active->value)
            ->with(['location:id,name,slug', 'coverMedia:id,service_id,url,is_cover,sort_order'])
            ->orderBy('id')
            ->get(['id', 'name', 'type', 'location_id', 'latitude', 'longitude', 'base_price']);

        if ($services->isEmpty()) {
            $this->command?->warn('Không có dịch vụ active để tạo bài viết.');

            return;
        }

        $timestamps = $this->buildPostSchedule($now, self::TOTAL_POSTS);
        $svcCount = $services->count();
        $touristCount = $tourists->count();

        $createdPosts = 0;
        $seededPostIds = [];

        for ($i = 1; $i <= self::TOTAL_POSTS; $i++) {
            // 60 du khách đầu làm tác giả đa dạng (trong đó 12 KOL viết 2-3 bài)
            $author = $i <= 36
                ? $tourists[($i - 1) % 12]
                : $tourists[12 + (($i - 37) % min(55, $touristCount - 12))];

            $service = $services[(($i - 1) * 2) % $svcCount];
            $hasAffiliate = ($i % 4 !== 0); // 75% gắn thẻ dịch vụ thật
            $affiliateCode = $hasAffiliate ? sprintf('STBAFF26-%03d', $i) : null;
            $createdAt = $timestamps[$i - 1];
            $locationName = $service->location?->name ?? 'Việt Nam';

            // Kiểm tra idempotent: bài affiliate theo affiliate_code, bài thường theo user_id + created_at
            $existing = $affiliateCode
                ? Post::where('affiliate_code', $affiliateCode)->first()
                : Post::where('user_id', $author->id)->where('created_at', $createdAt->toDateTimeString())->first();

            if ($existing) {
                $seededPostIds[] = $existing->id;

                continue;
            }

            $content = $this->buildPostContent($service->name, $service->type, $locationName, $hasAffiliate, $i);

            $postId = DB::table('posts')->insertGetId([
                'user_id' => $author->id,
                'content' => $content,
                'location_name' => $locationName,
                'latitude' => $service->latitude,
                'longitude' => $service->longitude,
                'service_id' => $hasAffiliate ? $service->id : null,
                'service_type' => $hasAffiliate ? $service->type : null,
                'affiliate_code' => $affiliateCode,
                'visibility' => 'public',
                'is_pinned' => $i <= 3,
                'likes_count' => 0,
                'comments_count' => 0,
                'shares_count' => 0,
                'views_count' => 120 + (($i * 37) % 1450),
                'affiliate_clicks_count' => $hasAffiliate ? (12 + (($i * 13) % 95)) : 0,
                'created_at' => $createdAt->toDateTimeString(),
                'updated_at' => $createdAt->toDateTimeString(),
            ]);

            $seededPostIds[] = $postId;
            $createdPosts++;

            // Post media (2 ảnh/bài: ảnh cover thật của dịch vụ + 1 ảnh phong cảnh du lịch ổn định)
            $mediaRows = [];
            $coverUrl = $service->coverMedia?->url;
            $extraImg1 = self::TRAVEL_GALLERY[$i % count(self::TRAVEL_GALLERY)];
            $extraImg2 = self::TRAVEL_GALLERY[($i + 5) % count(self::TRAVEL_GALLERY)];

            $urls = $coverUrl ? [$coverUrl, $extraImg1] : [$extraImg1, $extraImg2];
            if ($i % 3 === 0) {
                $urls[] = $extraImg2;
            }
            $urls = array_values(array_unique($urls));

            foreach ($urls as $sortIdx => $url) {
                $mediaRows[] = [
                    'post_id' => $postId,
                    'media_type' => 'image',
                    'url' => $url,
                    'width' => 1200,
                    'height' => 900,
                    'sort_order' => $sortIdx,
                    'created_at' => $createdAt->toDateTimeString(),
                    'updated_at' => $createdAt->toDateTimeString(),
                ];
            }
            DB::table('post_media')->insert($mediaRows);

            // Gắn 3 hashtags theo địa điểm & loại hình
            $tagIds = $this->resolveTagIds($service->location?->slug ?? '', $service->type, $tagsByName, $i);
            $pivotRows = array_map(fn (int $tid) => ['post_id' => $postId, 'tag_id' => $tid], $tagIds);
            DB::table('post_tags')->insertOrIgnore($pivotRows);
        }

        // 3. Tạo tương tác (~1.500 likes, ~450 comments lồng nhau, ~220 saved_posts, ~140 post_shares)
        $posts = Post::whereIn('id', $seededPostIds)->orderBy('id')->get(['id', 'user_id', 'created_at']);
        $touristIds = $tourists->pluck('id')->all();

        $likeRows = [];
        $saveRows = [];
        $shareRows = [];
        $commentsCreated = 0;

        $existingCommentPostIds = DB::table('comments')
            ->whereIn('post_id', $seededPostIds)
            ->distinct()
            ->pluck('post_id')
            ->flip()
            ->all();

        $existingSharePostIds = DB::table('post_shares')
            ->whereIn('post_id', $seededPostIds)
            ->distinct()
            ->pluck('post_id')
            ->flip()
            ->all();

        foreach ($posts as $pIdx => $post) {
            $postTime = Carbon::parse($post->created_at);

            // Likes: bài KOL (pIdx < 20) 20-28 tim, bài thường 10-16 tim -> tổng ~1.500 likes
            $likeTarget = $pIdx < 20 ? (20 + ($pIdx % 9)) : (10 + ($pIdx % 7));
            for ($k = 0; $k < $likeTarget; $k++) {
                $likerId = $touristIds[($pIdx * 11 + $k * 3) % $touristCount];
                $likedAt = $postTime->copy()->addMinutes(10 + $k * 25);
                if ($likedAt->greaterThan($now)) {
                    $likedAt = $now->copy()->subMinutes(($k % 30) + 1);
                }
                $likeRows[] = [
                    'user_id' => $likerId,
                    'post_id' => $post->id,
                    'created_at' => $likedAt->toDateTimeString(),
                ];
            }

            // Saved posts (~2-3 lượt/bài -> ~220 lượt lưu)
            $saveTarget = ($pIdx % 3 === 0) ? 3 : 2;
            for ($k = 0; $k < $saveTarget; $k++) {
                $saverId = $touristIds[($pIdx * 7 + $k * 13 + 5) % $touristCount];
                $savedAt = $postTime->copy()->addHours(1 + $k);
                if ($savedAt->greaterThan($now)) {
                    $savedAt = $now->copy()->subMinutes(5);
                }
                $saveRows[] = [
                    'user_id' => $saverId,
                    'post_id' => $post->id,
                    'created_at' => $savedAt->toDateTimeString(),
                ];
            }

            // Post shares (~1-2 lượt/bài -> ~140 lượt chia sẻ)
            if (! isset($existingSharePostIds[$post->id])) {
                $shareTarget = ($pIdx % 5 < 2) ? 2 : 1;
                for ($k = 0; $k < $shareTarget; $k++) {
                    $sharerId = $touristIds[($pIdx * 5 + $k * 17 + 9) % $touristCount];
                    $sharedAt = $postTime->copy()->addHours(2 + $k * 3);
                    if ($sharedAt->greaterThan($now)) {
                        $sharedAt = $now->copy()->subMinutes(10);
                    }
                    $shareRows[] = [
                        'post_id' => $post->id,
                        'user_id' => $sharerId,
                        'platform' => self::SHARE_PLATFORMS[($pIdx + $k) % count(self::SHARE_PLATFORMS)],
                        'created_at' => $sharedAt->toDateTimeString(),
                    ];
                }
            }

            // Comments: 3-4 bình luận gốc + 1-2 phản hồi lồng nhau từ tác giả -> ~450 comments
            if (! isset($existingCommentPostIds[$post->id])) {
                $rootCount = ($pIdx % 3 === 0) ? 4 : 3;
                for ($c = 0; $c < $rootCount; $c++) {
                    $commenterId = $touristIds[($pIdx * 9 + $c * 19 + 2) % $touristCount];
                    if ($commenterId === $post->user_id) {
                        $commenterId = $touristIds[($pIdx * 9 + $c * 19 + 3) % $touristCount];
                    }
                    $commentAt = $postTime->copy()->addMinutes(20 + $c * 55);
                    if ($commentAt->greaterThan($now)) {
                        $commentAt = $now->copy()->subMinutes(8 + $c);
                    }

                    $rootId = DB::table('comments')->insertGetId([
                        'post_id' => $post->id,
                        'user_id' => $commenterId,
                        'parent_id' => null,
                        'content' => self::ROOT_COMMENTS[($pIdx + $c * 3) % count(self::ROOT_COMMENTS)],
                        'likes_count' => ($pIdx + $c) % 6,
                        'created_at' => $commentAt->toDateTimeString(),
                        'updated_at' => $commentAt->toDateTimeString(),
                    ]);
                    $commentsCreated++;

                    // Tác giả trả lời 1-2 bình luận đầu tiên
                    if ($c === 0 || ($c === 1 && $pIdx % 2 === 0)) {
                        $replyAt = $commentAt->copy()->addMinutes(18);
                        if ($replyAt->greaterThan($now)) {
                            $replyAt = $now->copy()->subMinutes(2);
                        }
                        DB::table('comments')->insert([
                            'post_id' => $post->id,
                            'user_id' => $post->user_id,
                            'parent_id' => $rootId,
                            'content' => self::REPLY_COMMENTS[($pIdx + $c) % count(self::REPLY_COMMENTS)],
                            'likes_count' => ($pIdx % 4) + 1,
                            'created_at' => $replyAt->toDateTimeString(),
                            'updated_at' => $replyAt->toDateTimeString(),
                        ]);
                        $commentsCreated++;
                    }
                }
            }
        }

        foreach (array_chunk($likeRows, 400) as $chunk) {
            DB::table('likes')->insertOrIgnore($chunk);
        }
        foreach (array_chunk($saveRows, 300) as $chunk) {
            DB::table('saved_posts')->insertOrIgnore($chunk);
        }
        foreach (array_chunk($shareRows, 200) as $chunk) {
            DB::table('post_shares')->insert($chunk);
        }

        // 4. Mạng lưới Follows (~450 mối quan hệ + tặng thêm 18 follower cho tài khoản demo chính nếu có)
        $followRows = [];
        foreach ($touristIds as $idx => $followerId) {
            for ($k = 0; $k < 4; $k++) {
                // Ưu tiên follow các KOL (0..11) và bạn bè xung quanh
                $targetIdx = $k < 2 ? (($idx + $k * 5) % 12) : (($idx + $k * 11 + 7) % $touristCount);
                $followingId = $touristIds[$targetIdx];
                if ($followerId === $followingId) {
                    continue;
                }
                $followRows[] = [
                    'follower_id' => $followerId,
                    'following_id' => $followingId,
                    'created_at' => $now->copy()->subDays(($idx + $k * 4) % 90)->toDateTimeString(),
                ];
            }
        }

        $mainTourist = User::where('email', 'tranhoangviet@gmail.com')->first();
        if ($mainTourist) {
            for ($k = 0; $k < min(18, $touristCount); $k++) {
                if ($touristIds[$k] !== $mainTourist->id) {
                    $followRows[] = [
                        'follower_id' => $touristIds[$k],
                        'following_id' => $mainTourist->id,
                        'created_at' => $now->copy()->subDays(($k % 20) + 1)->toDateTimeString(),
                    ];
                }
            }
        }

        foreach (array_chunk($followRows, 300) as $chunk) {
            DB::table('follows')->insertOrIgnore($chunk);
        }

        // 5. Đồng bộ chính xác tất cả denormalized counters
        $this->recalculateSocialCounters();

        $this->command?->info(sprintf(
            'Đã đồng bộ %d bài viết MXH (%d tạo mới), %d comments mới, ~%d likes, ~%d follows và đồng bộ toàn bộ counters.',
            count($seededPostIds),
            $createdPosts,
            $commentsCreated,
            count($likeRows),
            count($followRows)
        ));
    }

    /**
     * @return array<int, Carbon>
     */
    private function buildPostSchedule(Carbon $now, int $total): array
    {
        // 4 bài năm 2025 + 96 bài trải 12 tháng 2026 (dày ở tháng 12 & 7 ngày gần nhất)
        $buckets = [
            ['year' => 2025, 'month' => 10, 'count' => 2],
            ['year' => 2025, 'month' => 11, 'count' => 1],
            ['year' => 2025, 'month' => 12, 'count' => 1],
            ['year' => 2026, 'month' => 1, 'count' => 4],
            ['year' => 2026, 'month' => 2, 'count' => 5],
            ['year' => 2026, 'month' => 3, 'count' => 5],
            ['year' => 2026, 'month' => 4, 'count' => 6],
            ['year' => 2026, 'month' => 5, 'count' => 6],
            ['year' => 2026, 'month' => 6, 'count' => 7],
            ['year' => 2026, 'month' => 7, 'count' => 8],
            ['year' => 2026, 'month' => 8, 'count' => 8],
            ['year' => 2026, 'month' => 9, 'count' => 9],
            ['year' => 2026, 'month' => 10, 'count' => 10],
            ['year' => 2026, 'month' => 11, 'count' => 12],
            ['year' => 2026, 'month' => 12, 'count' => 16],
        ];

        $dates = [];
        $seq = 0;
        foreach ($buckets as $b) {
            for ($k = 0; $k < $b['count']; $k++) {
                $seq++;
                if ($b['year'] === 2026 && $b['month'] === 12) {
                    $day = $k < 10 ? max(1, $now->day - ($k % 7)) : max(1, min($now->day, ($k * 2) % 15 + 1));
                } else {
                    $maxDay = Carbon::create($b['year'], $b['month'], 1)->daysInMonth;
                    $day = (($seq * 7 + $k * 3) % $maxDay) + 1;
                }
                $dt = Carbon::create($b['year'], $b['month'], $day, ($seq * 5) % 20 + 3, ($seq * 11) % 60, 0);
                if ($dt->greaterThan($now)) {
                    $dt = $now->copy()->subHours(($seq % 12) + 1);
                }
                $dates[] = $dt;
            }
        }

        return array_slice($dates, 0, $total);
    }

    private function buildPostContent(string $serviceName, string $type, string $locationName, bool $hasAffiliate, int $index): string
    {
        $cta = $hasAffiliate
            ? "\n\nMình có gắn thẻ {$serviceName} ngay bên dưới bài viết để bạn nào cần xem giá phòng/lịch trống có thể đặt nhanh luôn nhé!"
            : "\n\nBạn nào từng ghé {$locationName} mùa này có quán ngon hay góc sống ảo nào chia sẻ thêm dưới bình luận với mình nhé!";

        if ($type === 'tour') {
            $lines = [
                "Một ngày khám phá trọn vẹn {$locationName} cùng {$serviceName}! Lịch trình cực kỳ hợp lý, đi từ sáng tới chiều mà không hề mệt, ảnh chụp góc nào cũng lung linh.",
                "Review nhanh chuyến đi {$locationName} cuối tuần vừa rồi: đặt {$serviceName} cực kỳ tiện, đón tận nơi, hướng dẫn viên bản địa siêu vui tính và am hiểu văn hóa.",
                "Ai chuẩn bị đi {$locationName} thì nhớ thử trải nghiệm {$serviceName} nhé. Đồ ăn trưa đặc sản siêu ngon, check-in bằng mã QR chỉ mất 10 giây!",
            ];

            return $lines[$index % count($lines)].$cta;
        }

        if ($type === 'vehicle') {
            $lines = [
                "Kinh nghiệm tự do vi vu khắp {$locationName}: tụi mình đặt {$serviceName} giao tận nơi, xe mới sạch và chạy cực êm qua các cung đường ngắm cảnh.",
                "Đi nhóm 4–6 người ở {$locationName} thuê xe riêng đúng là chân ái! Đặt {$serviceName} giá minh bạch, tài xế nhiệt tình gợi ý toàn quán bản địa chuẩn vị.",
            ];

            return $lines[$index % count($lines)].$cta;
        }

        if ($type === 'homestay') {
            $lines = [
                "Tìm được một góc trú ẩn siêu bình yên tại {$locationName}: {$serviceName} 🌿 Phòng thơm, nhiều ánh sáng tự nhiên, chiều ra hiên nhâm nhi trà nóng ngắm hoàng hôn hết bài!",
                "Chuyến đi chữa lành 3N2Đ ở {$locationName} trọn vẹn hơn hẳn nhờ chọn đúng {$serviceName}. Decor tinh tế, chủ nhà dễ thương và chỉ toàn điểm ăn ngon gần đó.",
                "Góc review chân thật cho hội mê homestay tại {$locationName}: {$serviceName} sạch đẹp y hình, có bếp nhỏ tiện nghi và cực nhiều góc chụp ảnh sống ảo.",
            ];

            return $lines[$index % count($lines)].$cta;
        }

        $lines = [
            "Check-in kỳ nghỉ cuối năm tại {$serviceName} ({$locationName}) ✨ Phòng rộng, view thành phố/biển siêu thoáng và bữa sáng buffet phong phú đúng gu mình thích.",
            "Review nhanh sau 2 đêm lưu trú ở {$serviceName} – {$locationName}: vị trí trung tâm đi đâu cũng tiện, lễ tân 24/7 cực kỳ chu đáo và đặt qua app đang có ưu đãi lễ hội rất hời.",
            "Chuyến đi {$locationName} đáng nhớ nhất năm 2026! Ngủ ngon, đồ ăn ngon, dịch vụ tại {$serviceName} chỉn chu từ lúc check-in QR tới lúc trả phòng.",
            "Gợi ý điểm lưu trú chuẩn xịn cho kỳ nghỉ sắp tới tại {$locationName}: {$serviceName}. Phù hợp cả cặp đôi, gia đình lẫn nhóm bạn đi đổi gió cuối tuần!",
        ];

        return $lines[$index % count($lines)].$cta;
    }

    /**
     * @param  array<string, Tag>  $tagsByName
     * @return array<int, int>
     */
    private function resolveTagIds(string $locationSlug, string $type, array $tagsByName, int $index): array
    {
        $locTagMap = [
            'ha-noi' => 'hanoi',
            'da-nang' => 'danang',
            'hoi-an' => 'hoian',
            'phu-quoc' => 'phuquoc',
            'an-giang' => 'phuquoc',
            'da-lat' => 'dalat',
            'lam-dong' => 'dalat',
            'sa-pa' => 'sapa',
            'lao-cai' => 'sapa',
            'vinh-ha-long' => 'halong',
            'quang-ninh' => 'halong',
            'nha-trang' => 'nhatrang',
            'khanh-hoa' => 'nhatrang',
            'hue' => 'hue',
            'tp-ho-chi-minh' => 'saigon',
        ];

        $names = [];
        if (isset($locTagMap[$locationSlug])) {
            $names[] = $locTagMap[$locationSlug];
        } else {
            $names[] = 'checkinvietnam';
        }

        $names[] = match ($type) {
            'homestay' => 'homestaydep',
            'tour' => ($index % 2 === 0 ? 'foodtour' : 'biendao'),
            'vehicle' => 'dulichtutuc',
            default => ($locationSlug === 'vinh-ha-long' ? 'duthuyen' : 'reviewkhachsan'),
        };

        $extras = ['checkinvietnam', 'kinhnghiemdulich', 'dulichtutuc', 'angiodau', 'sanmay'];
        $names[] = $extras[$index % count($extras)];

        $ids = [];
        foreach (array_unique($names) as $n) {
            if (isset($tagsByName[$n])) {
                $ids[] = $tagsByName[$n]->id;
            }
        }

        return $ids;
    }

    private function recalculateSocialCounters(): void
    {
        DB::statement(<<<'SQL'
            UPDATE posts p
            SET
                likes_count = COALESCE((SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id), 0),
                comments_count = COALESCE((SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL), 0),
                shares_count = COALESCE((SELECT COUNT(*) FROM post_shares s WHERE s.post_id = p.id), 0)
            WHERE p.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            UPDATE social_profiles sp
            SET
                followers_count = COALESCE((SELECT COUNT(*) FROM follows f WHERE f.following_id = sp.user_id), 0),
                following_count = COALESCE((SELECT COUNT(*) FROM follows f WHERE f.follower_id = sp.user_id), 0),
                posts_count = COALESCE((SELECT COUNT(*) FROM posts p WHERE p.user_id = sp.user_id AND p.deleted_at IS NULL), 0)
        SQL);

        DB::statement(<<<'SQL'
            UPDATE tags t
            SET posts_count = COALESCE((SELECT COUNT(*) FROM post_tags pt WHERE pt.tag_id = t.id), 0)
        SQL);
    }
}

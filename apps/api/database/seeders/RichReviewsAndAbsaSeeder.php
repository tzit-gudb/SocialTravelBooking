<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Review;
use App\Models\Service;
use App\Models\ServiceAspectSummary;
use App\Services\ReviewService;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RichReviewsAndAbsaSeeder extends Seeder
{
    public const TARGET_REVIEWS = 650;

    public const PENDING_FOR_LIVE_AI = 20;

    /** @var array<int, string> */
    private const REVIEW_IMAGES = [
        'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=900&q=80',
    ];

    /** @var array<int, string> */
    private const PROVIDER_REPLIES = [
        'Cảm ơn bạn đã tin tưởng lựa chọn dịch vụ và dành thời gian chia sẻ trải nghiệm chi tiết. Rất mong sớm được đón tiếp bạn quay lại trong chuyến đi tiếp theo!',
        'Đội ngũ chúng tôi thực sự trân trọng những đánh giá chân thành của bạn. Mọi góp ý đều đã được chuyển tới bộ phận vận hành để phục vụ ngày càng chu đáo hơn.',
        'Xin cảm ơn bạn và gia đình đã lưu lại những kỷ niệm đẹp cùng chúng tôi! Hẹn gặp lại bạn với thật nhiều ưu đãi cho lần ghé thăm tới.',
        'Cảm ơn phản hồi quý giá của bạn. Chúng tôi đã ghi nhận điểm cần cải thiện và sẽ nâng cấp chất lượng phục vụ tốt hơn nữa trong thời gian tới.',
    ];

    public function run(): void
    {
        /** @var ReviewService $reviewService */
        $reviewService = app(ReviewService::class);

        $existingSeededCount = Review::query()
            ->whereHas('booking', fn ($q) => $q->where('booking_code', 'like', 'STB-R26-%'))
            ->count();
        $remainingQuota = max(0, self::TARGET_REVIEWS - $existingSeededCount);

        $existingBookingIds = Review::query()->pluck('booking_id')->flip()->all();
        $existingUserServicePairs = Review::query()
            ->get(['user_id', 'service_id'])
            ->mapWithKeys(fn (Review $r) => ["{$r->user_id}:{$r->service_id}" => true])
            ->all();

        $completedBookings = $remainingQuota > 0
            ? Booking::query()
                ->where('booking_code', 'like', 'STB-R26-%')
                ->where('status', 'completed')
                ->with(['service:id,name,type,location_id', 'service.location:id,name'])
                ->orderBy('id')
                ->get()
            : collect();

        if ($remainingQuota > 0 && $completedBookings->isEmpty()) {
            $this->command?->warn('Chưa có đơn completed từ RichBookingsAndRevenueSeeder.');

            return;
        }

        // Ưu tiên chọn rải đều theo vòng để 100% dịch vụ đều nhận đủ 2–4 đánh giá trước khi cộng thêm
        $byService = $completedBookings->groupBy('service_id');
        $selectedBookings = [];
        $usedUserService = $existingUserServicePairs;

        for ($round = 0; $round < 8 && count($selectedBookings) < $remainingQuota; $round++) {
            foreach ($byService as $serviceBookings) {
                if (count($selectedBookings) >= $remainingQuota) {
                    break;
                }
                if (! isset($serviceBookings[$round])) {
                    continue;
                }
                $bk = $serviceBookings[$round];
                if (isset($existingBookingIds[$bk->id])) {
                    continue;
                }
                $pairKey = "{$bk->user_id}:{$bk->service_id}";
                if (isset($usedUserService[$pairKey])) {
                    continue;
                }
                $usedUserService[$pairKey] = true;
                $selectedBookings[] = $bk;
            }
        }

        // Chọn 20 đánh giá để trạng thái pending cho model AI ABSA thật (5 mỗi loại: hotel, homestay, tour, vehicle)
        $pendingQuota = ['hotel' => 5, 'homestay' => 5, 'tour' => 5, 'vehicle' => 5];
        $pendingBookingIds = [];
        // Duyệt từ cuối danh sách để mọi dịch vụ vẫn có sẵn ít nhất 2 đánh giá đã phân tích
        for ($idx = count($selectedBookings) - 1; $idx >= 0; $idx--) {
            $bk = $selectedBookings[$idx];
            $t = $bk->service?->type ?? 'hotel';
            if (($pendingQuota[$t] ?? 0) > 0) {
                $pendingBookingIds[$bk->id] = true;
                $pendingQuota[$t]--;
            }
            if (array_sum($pendingQuota) === 0) {
                break;
            }
        }

        $createdReviews = 0;
        $createdSentiments = 0;
        $pendingCount = 0;
        $affectedServiceIds = [];

        foreach ($selectedBookings as $idx => $bk) {
            $service = $bk->service;
            if (! $service) {
                continue;
            }
            $serviceType = $service->type ?? 'hotel';
            $locationName = $service->location?->name ?? 'Việt Nam';
            $isPendingLive = isset($pendingBookingIds[$bk->id]);

            $tier = $this->resolveSentimentTier($idx);
            $payload = $this->buildReviewPayload($serviceType, $service->name, $locationName, $tier, $idx);

            $reviewedAt = Carbon::parse($bk->end_date)->addDays(1 + ($idx % 4))->setTime(9 + ($idx % 12), ($idx * 11) % 60);
            if ($reviewedAt->greaterThan(now())) {
                $reviewedAt = Carbon::parse($bk->created_at)->addHours(3);
                if ($reviewedAt->greaterThan(now())) {
                    $reviewedAt = now()->subMinutes(15 + ($idx % 120));
                }
            }

            $hasReply = ! $isPendingLive && ($idx % 100 < 65);
            $replyAt = $hasReply ? $reviewedAt->copy()->addHours(4 + ($idx % 18)) : null;
            if ($replyAt && $replyAt->greaterThan(now())) {
                $replyAt = now()->subMinutes(5);
            }

            $reviewImages = ($idx % 4 === 0)
                ? [self::REVIEW_IMAGES[$idx % count(self::REVIEW_IMAGES)]]
                : null;

            $overallScore = $isPendingLive ? null : $payload['overall_score'];
            $manualRating = $isPendingLive ? null : (int) max(1, min(5, round($overallScore)));

            $reviewId = DB::table('reviews')->insertGetId([
                'booking_id' => $bk->id,
                'service_id' => $service->id,
                'user_id' => $bk->user_id,
                'rating' => $manualRating,
                'ai_overall_score' => $overallScore,
                'ai_status' => $isPendingLive ? 'pending' : 'completed',
                'ai_analyzed_at' => $isPendingLive ? null : $reviewedAt->copy()->addMinutes(2)->toDateTimeString(),
                'is_hidden' => false,
                'cleanliness_rating' => $payload['sub_ratings']['cleanliness'],
                'service_rating' => $payload['sub_ratings']['service'],
                'location_rating' => $payload['sub_ratings']['location'],
                'value_rating' => $payload['sub_ratings']['value'],
                'content' => $payload['content'],
                'aspect_comments' => json_encode($payload['aspect_comments'], JSON_UNESCAPED_UNICODE),
                'pros' => $payload['pros'],
                'cons' => $payload['cons'],
                'is_recommended' => $tier !== 'critical',
                'images' => $reviewImages ? json_encode($reviewImages) : null,
                'provider_reply' => $hasReply ? self::PROVIDER_REPLIES[$idx % count(self::PROVIDER_REPLIES)] : null,
                'provider_reply_at' => $replyAt?->toDateTimeString(),
                'created_at' => $reviewedAt->toDateTimeString(),
                'updated_at' => ($replyAt ?? $reviewedAt)->toDateTimeString(),
            ]);

            $createdReviews++;
            $affectedServiceIds[$service->id] = true;

            if ($isPendingLive) {
                $pendingCount++;

                continue;
            }

            $sentimentRows = [];
            foreach ($payload['aspects'] as $aspectKey => $info) {
                $sentimentRows[] = [
                    'review_id' => $reviewId,
                    'aspect' => $aspectKey,
                    'polarity' => $info['polarity'],
                    'soft_score' => $info['soft_score'],
                    'confidence' => $info['confidence'],
                    'prob_positive' => $info['prob_positive'],
                    'prob_neutral' => $info['prob_neutral'],
                    'prob_negative' => $info['prob_negative'],
                    'keywords' => json_encode($info['keywords'], JSON_UNESCAPED_UNICODE),
                    'created_at' => $reviewedAt->toDateTimeString(),
                    'updated_at' => $reviewedAt->toDateTimeString(),
                ];
            }

            if ($sentimentRows !== []) {
                DB::table('review_aspect_sentiments')->insert($sentimentRows);
                $createdSentiments += count($sentimentRows);
            }
        }

        // Tổng hợp service_aspect_summaries, services.rating_avg và sinh tóm tắt AI tiếng Việt chuẩn cho toàn bộ dịch vụ
        $servicesToRecalc = Service::query()
            ->whereIn('id', array_keys($affectedServiceIds))
            ->get();

        // Nếu chạy lại idempotent (không thêm review mới), vẫn bảo đảm các dịch vụ đã có review có đầy đủ ai_review_summary
        if ($servicesToRecalc->isEmpty()) {
            $servicesToRecalc = Service::query()
                ->whereHas('reviews', fn ($q) => $q->where('ai_status', 'completed')->where('is_hidden', false))
                ->get();
        }

        foreach ($servicesToRecalc as $service) {
            $reviewService->recalculateServiceSummaries($service);
            $this->populateAiSummaries($service);
        }

        $this->command?->info(sprintf(
            'Đã đồng bộ %d reviews mới (%d đã phân tích ABSA với %d bản ghi sentiment, %d pending cho AI thật) và cập nhật tóm tắt AI cho %d dịch vụ.',
            $createdReviews,
            $createdReviews - $pendingCount,
            $createdSentiments,
            $pendingCount,
            $servicesToRecalc->count()
        ));
    }

    private function resolveSentimentTier(int $idx): string
    {
        $m = $idx % 100;
        if ($m < 55) {
            return 'very_positive';
        }
        if ($m < 83) {
            return 'positive';
        }
        if ($m < 95) {
            return 'mixed';
        }

        return 'critical';
    }

    /**
     * @return array{
     *   content: string,
     *   aspect_comments: array<string, string>,
     *   pros: string,
     *   cons: ?string,
     *   sub_ratings: array{cleanliness: int, service: int, location: int, value: int},
     *   overall_score: float,
     *   aspects: array<string, array<string, mixed>>
     * }
     */
    private function buildReviewPayload(string $type, string $serviceName, string $locationName, string $tier, int $idx): array
    {
        $variant = $idx % 3;

        if ($type === 'tour') {
            $templates = [
                'very_positive' => [
                    'content' => [
                        "Chuyến đi cùng {$serviceName} thật sự vượt mong đợi! Lịch trình sắp xếp khoa học, đi trọn các điểm đẹp nhất tại {$locationName} mà không hề bị vội.",
                        "Trải nghiệm quá tuyệt vời ở {$locationName}. Hướng dẫn viên nhiệt tình, chụp ảnh có tâm và bữa trưa đặc sản rất ngon miệng.",
                        "Gia đình mình đặt {$serviceName} dịp cuối tuần và ai cũng hài lòng. Xe đưa đón đúng giờ, thông tin minh bạch, check-in QR cực nhanh.",
                    ][$variant],
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Xe du lịch đời mới máy lạnh mát, dụng cụ và áo phao sạch sẽ, tổ chức đúng giờ.',
                        'SERVICE' => 'Hướng dẫn viên bản địa am hiểu văn hóa, nhiệt tình hỗ trợ cả người lớn tuổi lẫn trẻ nhỏ.',
                        'LOCATION' => "Các điểm tham quan tại {$locationName} đều rất đẹp, thời gian dừng chụp ảnh hợp lý.",
                        'PRICES' => 'Giá tour trọn gói đã bao gồm vé tham quan và ăn trưa, không phát sinh phụ phí.',
                        'FOOD_EXPERIENCE' => 'Bữa ăn đặc sản địa phương phong phú, nóng hổi và hợp khẩu vị cả đoàn.',
                    ],
                    'pros' => 'Lịch trình hợp lý, HDV nhiệt tình, ẩm thực ngon, không phụ thu ẩn.',
                    'cons' => null,
                ],
                'positive' => [
                    'content' => [
                        "Tour {$serviceName} tổ chức bài bản, đi được nhiều điểm đặc sắc tại {$locationName}. Rất đáng trải nghiệm nếu đi lần đầu.",
                        'Nhìn chung rất hài lòng với chất lượng phục vụ và sự chu đáo của đoàn. Giá cả hợp lý so với những gì nhận được.',
                        'Trải nghiệm vui vẻ cùng nhóm bạn, HDV hài hước và hỗ trợ check-in nhanh gọn.',
                    ][$variant],
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Phương tiện di chuyển êm ái, nước suối và khăn lạnh chuẩn bị đầy đủ.',
                        'SERVICE' => 'Nhân viên tư vấn trước chuyến đi kỹ lưỡng, HDV thân thiện.',
                        'LOCATION' => "Khung cảnh {$locationName} đẹp, điểm đón trả thuận tiện ngay trung tâm.",
                        'PRICES' => 'Mức giá hợp lý khi áp thêm mã giảm giá của sàn.',
                        'FOOD_EXPERIENCE' => 'Bữa trưa ổn, nhiều món địa phương dễ ăn.',
                    ],
                    'pros' => 'Đúng giờ, HDV thân thiện, cảnh đẹp.',
                    'cons' => 'Cuối tuần lượng khách tham quan hơi đông ở điểm check-in chính.',
                ],
                'mixed' => [
                    'content' => "Trải nghiệm {$serviceName} nhìn chung ổn, cảnh đẹp và HDV dễ thương, nhưng lịch trình buổi chiều hơi gấp một chút do kẹt xe.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Xe sạch sẽ nhưng điều hòa hàng ghế cuối hơi yếu nhẹ vào buổi trưa.',
                        'SERVICE' => 'HDV nhiệt tình, giải đáp tốt mọi thắc mắc của khách.',
                        'LOCATION' => "Điểm tham quan tại {$locationName} rất đáng đi, chỉ hơi đông giờ cao điểm.",
                        'PRICES' => 'Giá ở mức trung bình so với mặt bằng chung.',
                        'FOOD_EXPERIENCE' => 'Đồ ăn tạm ổn, nếu thêm lựa chọn món chay sẽ tốt hơn.',
                    ],
                    'pros' => 'Cảnh đẹp, HDV vui vẻ.',
                    'cons' => 'Thời gian tự do tại điểm cuối hơi ngắn.',
                ],
                'critical' => [
                    'content' => "Cảnh quan {$locationName} rất đẹp nhưng khâu đón khách của {$serviceName} hôm mình đi bị trễ gần 25 phút và bữa trưa chưa đa dạng như kỳ vọng.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Xe đón bị trễ giờ khiến lịch trình sáng bị dồn lại.',
                        'SERVICE' => 'HDV có xin lỗi và cố gắng hỗ trợ nhưng điều phối cần chuyên nghiệp hơn.',
                        'LOCATION' => 'Điểm đến vẫn rất đẹp, bù lại phần nào trải nghiệm.',
                        'PRICES' => 'Giá chưa thật sự tương xứng với chất lượng bữa ăn đi kèm.',
                        'FOOD_EXPERIENCE' => 'Thực đơn ít món và phục vụ hơi chậm.',
                    ],
                    'pros' => 'Điểm tham quan đẹp.',
                    'cons' => 'Đón trễ giờ, bữa trưa cần cải thiện.',
                ],
            ];
        } elseif ($type === 'vehicle') {
            $templates = [
                'very_positive' => [
                    'content' => [
                        "Thuê dịch vụ {$serviceName} cực kỳ ưng ý! Xe đời mới, sạch bóng không mùi, giao nhận đúng hẹn ngay tại điểm đón ở {$locationName}.",
                        "Tài xế lái xe êm, am hiểu đường xá {$locationName} và gợi ý thêm nhiều quán ăn ngon. Thủ tục nhận xe qua QR rất nhanh.",
                        'Chất lượng xe tuyệt vời, phanh và lốp kiểm tra kỹ, giá niêm yết rõ ràng không phát sinh thêm chi phí.',
                    ][$variant],
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Xe đời mới, nội thất sạch sẽ, máy lạnh mát sâu và vận hành êm ái.',
                        'SERVICE' => 'Nhân viên giao xe đúng giờ, hướng dẫn tận tình và hỗ trợ 24/7 nhanh chóng.',
                        'LOCATION' => "Giao nhận xe tận nơi ngay trung tâm {$locationName} cực kỳ tiện lợi.",
                        'PRICES' => 'Giá thuê minh bạch, cạnh tranh và không phụ thu vô lý.',
                    ],
                    'pros' => 'Xe mới sạch, giao đúng giờ, thủ tục nhanh gọn.',
                    'cons' => null,
                ],
                'positive' => [
                    'content' => "Dịch vụ {$serviceName} uy tín, xe chạy mượt trên cung đường {$locationName}. Sẽ tiếp tục đặt lại khi có dịp.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Xe còn rất mới, đầy đủ giấy tờ và bảo hiểm theo quy định.',
                        'SERVICE' => 'Thủ tục nhận trả đơn giản, nhân viên lịch sự.',
                        'LOCATION' => 'Điểm giao xe dễ tìm, hỗ trợ giao tận khách sạn.',
                        'PRICES' => 'Giá thuê hợp lý cho nhóm bạn hoặc gia đình.',
                    ],
                    'pros' => 'Xe chạy ổn định, nhân viên nhiệt tình.',
                    'cons' => 'Nên nhắn xác nhận biển số xe sớm hơn 1 tiếng trước giờ nhận.',
                ],
                'mixed' => [
                    'content' => "Xe của {$serviceName} chạy ổn và giá tốt, nhưng giao xe chậm khoảng 15 phút so với lịch hẹn do giờ cao điểm.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Xe chạy êm, có vài vết trầy nhẹ bên ngoài nhưng không ảnh hưởng vận hành.',
                        'SERVICE' => 'Nhân viên thân thiện, đã chủ động gọi báo trước khi giao trễ.',
                        'LOCATION' => "Giao nhận ngay gần khu trung tâm {$locationName}, khá tiện.",
                        'PRICES' => 'Giá thuê rất dễ chịu.',
                    ],
                    'pros' => 'Giá tốt, nhân viên dễ thương.',
                    'cons' => 'Giao xe hơi trễ nhẹ giờ cao điểm.',
                ],
                'critical' => [
                    'content' => 'Thủ tục xác nhận hơi lâu và xe lúc nhận còn ít xăng hơn mô tả, tuy nhiên đội hỗ trợ đã xử lý bù chi phí sau khi phản ánh.',
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Nội thất xe chưa được vệ sinh kỹ trước khi bàn giao.',
                        'SERVICE' => 'Phản hồi ban đầu hơi chậm, cần cải thiện khâu kiểm tra xe trước giao.',
                        'LOCATION' => 'Điểm nhận xe dễ tìm.',
                        'PRICES' => 'Giá ở mức trung bình.',
                    ],
                    'pros' => 'Có hỗ trợ giải quyết khi khách phản ánh.',
                    'cons' => 'Cần vệ sinh xe kỹ hơn và giao đúng giờ hơn.',
                ],
            ];
        } elseif ($type === 'homestay') {
            $templates = [
                'very_positive' => [
                    'content' => [
                        "{$serviceName} có không gian siêu chill và ấm cúng! Phòng sạch thơm, nhiều góc sống ảo đẹp và chủ nhà cực kỳ dễ thương.",
                        "Rất thích cảm giác riêng tư và yên bình khi nghỉ tại {$serviceName} ở {$locationName}. Sáng dậy mở cửa sổ đón nắng cực thư giãn.",
                        "Nhóm bạn mình ở 2 đêm tại {$serviceName} và chấm 10/10 cho sự chỉn chu. Đầy đủ bếp nấu, wifi mạnh và gần nhiều quán cafe đẹp.",
                    ][$variant],
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Phòng decor tinh tế, sạch sẽ, chăn ga thơm tho, wifi mạnh và điều hòa êm.',
                        'SERVICE' => 'Chủ nhà thân thiện, hỗ trợ nhận phòng sớm và chỉ dẫn quán ăn bản địa cực chuẩn.',
                        'LOCATION' => "Vị trí thuận tiện di chuyển quanh {$locationName}, không gian yên tĩnh, view thoáng.",
                        'PRICES' => 'Giá phòng rất hời so với không gian và tiện nghi nhận được.',
                        'FOOD_EXPERIENCE' => 'Góc bếp sạch sẽ, trà cà phê pha sẵn thơm ngon và có hỗ trợ chuẩn bị BBQ.',
                    ],
                    'pros' => 'Không gian ấm cúng, sạch sẽ, chủ nhà nhiệt tình, giá mềm.',
                    'cons' => null,
                ],
                'positive' => [
                    'content' => "Ở {$serviceName} rất thoải mái, đúng như hình chụp trên ứng dụng. Phù hợp cho cặp đôi hoặc nhóm bạn thích không gian gần gũi.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Phòng ốc gọn gàng, nước nóng mạnh, đầy đủ đồ dùng cơ bản.',
                        'SERVICE' => 'Check-in nhanh bằng mã QR, chủ nhà phản hồi tin nhắn rất nhanh.',
                        'LOCATION' => "Nằm ở khu yên tĩnh của {$locationName}, đi bộ vài phút có nhiều hàng quán.",
                        'PRICES' => 'Mức giá hợp lý cho kỳ nghỉ cuối tuần.',
                        'FOOD_EXPERIENCE' => 'Bữa sáng nhẹ địa phương khá ngon miệng.',
                    ],
                    'pros' => 'Đúng hình, sạch sẽ, dễ di chuyển.',
                    'cons' => 'Hẻm vào ô tô lớn cần đỗ cách cửa khoảng 30m.',
                ],
                'mixed' => [
                    'content' => "Không gian {$serviceName} đẹp và chủ nhà dễ mến, nhưng cách âm giữa các phòng chưa thật sự tuyệt đối vào tối cuối tuần.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Decor đẹp mắt, sạch sẽ nhưng cách âm phòng ở mức khá.',
                        'SERVICE' => 'Chủ nhà chu đáo, hỗ trợ nhiệt tình.',
                        'LOCATION' => "Thuận tiện đi lại các điểm chơi tại {$locationName}.",
                        'PRICES' => 'Giá chấp nhận được.',
                        'FOOD_EXPERIENCE' => 'Tiện ích bếp cơ bản ổn.',
                    ],
                    'pros' => 'Decor đẹp, chủ nhà thân thiện.',
                    'cons' => 'Cách âm cần cải thiện thêm.',
                ],
                'critical' => [
                    'content' => "Vị trí {$serviceName} khá tiện nhưng phòng mình nhận điều hòa làm lạnh hơi chậm và áp lực nước tắm buổi tối hơi yếu.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Điều hòa làm mát chậm và vòi sen nước hơi yếu vào giờ cao điểm.',
                        'SERVICE' => 'Nhân viên hỗ trợ xử lý nhưng mất khá nhiều thời gian chờ.',
                        'LOCATION' => "Gần trung tâm {$locationName}, dễ gọi xe.",
                        'PRICES' => 'Giá cuối tuần hơi cao so với chất lượng tiện nghi thực tế.',
                        'FOOD_EXPERIENCE' => 'Không gian bếp chung hơi nhỏ.',
                    ],
                    'pros' => 'Vị trí dễ đi lại.',
                    'cons' => 'Cần bảo trì điều hòa và hệ thống nước nóng.',
                ],
            ];
        } else {
            // hotel (bao gồm resort & du thuyền)
            $templates = [
                'very_positive' => [
                    'content' => [
                        "Kỳ nghỉ tại {$serviceName} quá tuyệt vời! Phòng rộng rãi, view đẹp, giường ngủ cực êm và đội ngũ lễ tân 24/7 phục vụ chuyên nghiệp.",
                        "Mình và gia đình rất hài lòng khi lưu trú ở {$serviceName} ({$locationName}). Từ khâu check-in QR nhanh gọn tới bữa sáng buffet đều chỉn chu.",
                        "Đáng đồng tiền bát gạo! Vị trí trung tâm tiện đi khắp {$locationName}, phòng sạch bóng, tiện nghi đầy đủ và nhân viên luôn niềm nở.",
                    ][$variant],
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Phòng ốc rộng rãi, cách âm tốt, nội thất hiện đại, nệm êm và phòng tắm sạch bóng.',
                        'SERVICE' => 'Lễ tân 24/7 chuyên nghiệp, thân thiện, hỗ trợ gửi hành lý và đặt xe rất chu đáo.',
                        'LOCATION' => "Tọa lạc vị trí đắc địa tại {$locationName}, cực thuận tiện di chuyển ra các điểm tham quan.",
                        'PRICES' => 'Mức giá hoàn toàn xứng đáng với tiêu chuẩn dịch vụ và tiện ích cao cấp.',
                        'FOOD_EXPERIENCE' => 'Bữa sáng đa dạng món Á - Âu và đặc sản địa phương, đồ ăn luôn nóng sốt.',
                    ],
                    'pros' => 'Phòng đẹp sạch, vị trí trung tâm, nhân viên chuyên nghiệp, ăn sáng ngon.',
                    'cons' => null,
                ],
                'positive' => [
                    'content' => [
                        "{$serviceName} là lựa chọn rất đáng tin cậy khi tới {$locationName}. Phòng sạch sẽ, đầy đủ tiện nghi và thủ tục nhận phòng nhanh.",
                        'Trải nghiệm lưu trú dễ chịu, nhân viên lịch sự và khu vực xung quanh có nhiều quán ăn ngon. Sẽ quay lại trong chuyến công tác tới.',
                        'Chất lượng phòng ổn định, wifi khỏe để làm việc, giá đặt trên ứng dụng có ưu đãi nên rất tiết kiệm.',
                    ][$variant],
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Phòng sạch sẽ, gọn gàng, điều hòa mát và wifi ổn định.',
                        'SERVICE' => 'Nhân viên lễ tân nhiệt tình, xử lý yêu cầu nhanh.',
                        'LOCATION' => "Gần nhiều điểm ăn uống và tham quan nổi tiếng tại {$locationName}.",
                        'PRICES' => 'Giá hợp lý, minh bạch đúng như đặt trên app.',
                        'FOOD_EXPERIENCE' => 'Nhà hàng phục vụ ổn, đồ uống quầy bar pha chế vừa miệng.',
                    ],
                    'pros' => 'Sạch sẽ, nhân viên nhiệt tình, vị trí thuận lợi.',
                    'cons' => 'Thang máy giờ trả phòng hơi đông một chút.',
                ],
                'mixed' => [
                    'content' => "Vị trí của {$serviceName} rất tiện đi lại ở {$locationName} và nhân viên dễ thương, nhưng nội thất phòng đã có dấu hiệu cũ nhẹ và check-in cuối tuần hơi lâu.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Phòng sạch nhưng một số chi tiết nội thất cần nâng cấp mới hơn.',
                        'SERVICE' => 'Nhân viên thân thiện, tuy giờ cao điểm làm thủ tục hơi chờ lâu.',
                        'LOCATION' => "Vị trí rất tốt tại {$locationName}, đi đâu cũng gần.",
                        'PRICES' => 'Giá ở mức trung bình.',
                        'FOOD_EXPERIENCE' => 'Bữa sáng vừa đủ món, chưa thật sự nổi bật.',
                    ],
                    'pros' => 'Vị trí đẹp, nhân viên niềm nở.',
                    'cons' => 'Giờ cao điểm check-in hơi lâu.',
                ],
                'critical' => [
                    'content' => "Điểm cộng là vị trí {$serviceName} thuận tiện, nhưng phòng cách âm chưa tốt và thời gian chờ dọn phòng lúc nhận khá lâu.",
                    'aspect_comments' => [
                        'FACILITIES_QUALITY' => 'Cách âm phòng chưa tốt nên hơi nghe tiếng hành lang buổi tối.',
                        'SERVICE' => 'Khâu chuẩn bị phòng bị trễ khoảng 20 phút so với giờ nhận phòng.',
                        'LOCATION' => "Vị trí trung tâm {$locationName} dễ di chuyển.",
                        'PRICES' => 'Giá chưa thật sự tương xứng trong dịp cuối tuần cao điểm.',
                        'FOOD_EXPERIENCE' => 'Món ăn sáng bổ sung hơi chậm khi khách đông.',
                    ],
                    'pros' => 'Vị trí trung tâm thuận tiện.',
                    'cons' => 'Cách âm chưa tốt, cần đẩy nhanh khâu dọn phòng.',
                ],
            ];
        }

        $tpl = $templates[$tier];
        $allowedAspects = $type === 'vehicle'
            ? ['FACILITIES_QUALITY', 'SERVICE', 'LOCATION', 'PRICES', 'GENERAL']
            : ['FACILITIES_QUALITY', 'SERVICE', 'LOCATION', 'PRICES', 'FOOD_EXPERIENCE', 'GENERAL'];

        $aspects = [];
        $scores = [];
        foreach ($allowedAspects as $aIdx => $aspectKey) {
            $spec = $this->buildAspectPrediction($aspectKey, $tier, $idx + $aIdx);
            $aspects[$aspectKey] = $spec;
            $scores[] = $spec['soft_score'];
        }

        $overallScore = round(array_sum($scores) / count($scores), 2);
        $baseStar = match ($tier) {
            'very_positive' => 5,
            'positive' => 4,
            'mixed' => 4,
            default => 3,
        };

        return [
            'content' => $tpl['content'],
            'aspect_comments' => $tpl['aspect_comments'],
            'pros' => $tpl['pros'],
            'cons' => $tpl['cons'],
            'sub_ratings' => [
                'cleanliness' => $tier === 'critical' ? 3 : $baseStar,
                'service' => $tier === 'critical' ? 3 : $baseStar,
                'location' => $tier === 'critical' ? 4 : min(5, $baseStar + ($idx % 2)),
                'value' => $tier === 'mixed' ? 3 : ($tier === 'critical' ? 2 : $baseStar),
            ],
            'overall_score' => $overallScore,
            'aspects' => $aspects,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function buildAspectPrediction(string $aspect, string $tier, int $seed): array
    {
        $polarity = match ($tier) {
            'very_positive' => 'positive',
            'positive' => ($aspect === 'PRICES' && $seed % 5 === 0) ? 'neutral' : 'positive',
            'mixed' => in_array($aspect, ['LOCATION', 'SERVICE'], true) ? 'positive' : 'neutral',
            default => $aspect === 'LOCATION' ? 'positive' : (($aspect === 'PRICES' || $aspect === 'FACILITIES_QUALITY') ? 'negative' : 'neutral'),
        };

        $jitter = (($seed % 5) - 2) * 0.04;
        if ($polarity === 'positive') {
            $pPos = round(min(0.97, max(0.76, ($tier === 'very_positive' ? 0.92 : 0.84) + $jitter)), 3);
            $pNeu = round(max(0.02, (1.0 - $pPos) * 0.8), 3);
            $pNeg = round(max(0.005, 1.0 - $pPos - $pNeu), 3);
        } elseif ($polarity === 'neutral') {
            $pNeu = round(min(0.84, max(0.62, 0.72 + $jitter)), 3);
            $pPos = round((1.0 - $pNeu) * 0.6, 3);
            $pNeg = round(max(0.01, 1.0 - $pNeu - $pPos), 3);
        } else {
            $pNeg = round(min(0.88, max(0.65, 0.76 + $jitter)), 3);
            $pNeu = round((1.0 - $pNeg) * 0.75, 3);
            $pPos = round(max(0.01, 1.0 - $pNeg - $pNeu), 3);
        }

        $sum = $pPos + $pNeu + $pNeg;
        $softScore = round(max(1.0, min(5.0, (5.0 * $pPos + 3.0 * $pNeu + 1.0 * $pNeg) / $sum)), 2);

        $keywordBank = [
            'FACILITIES_QUALITY' => [
                'positive' => ['sạch sẽ', 'tiện nghi hiện đại', 'thoáng mát'],
                'neutral' => ['cơ bản ổn', 'cách âm trung bình'],
                'negative' => ['cách âm kém', 'cần bảo trì'],
            ],
            'SERVICE' => [
                'positive' => ['nhân viên nhiệt tình', 'check-in nhanh', 'chu đáo'],
                'neutral' => ['phục vụ ổn', 'chờ hơi lâu'],
                'negative' => ['phản hồi chậm', 'chuẩn bị trễ'],
            ],
            'LOCATION' => [
                'positive' => ['vị trí trung tâm', 'dễ di chuyển', 'view đẹp'],
                'neutral' => ['khá thuận tiện', 'hơi đông cuối tuần'],
                'negative' => ['hơi xa trung tâm'],
            ],
            'PRICES' => [
                'positive' => ['giá hợp lý', 'đáng tiền', 'minh bạch'],
                'neutral' => ['giá trung bình'],
                'negative' => ['giá cao điểm hơi cao'],
            ],
            'FOOD_EXPERIENCE' => [
                'positive' => ['đồ ăn ngon', 'bữa sáng đa dạng', 'đặc sản địa phương'],
                'neutral' => ['đồ ăn vừa miệng'],
                'negative' => ['ít món', 'lên món chậm'],
            ],
            'GENERAL' => [
                'positive' => ['rất hài lòng', 'đáng trải nghiệm', 'sẽ quay lại'],
                'neutral' => ['trải nghiệm khá ổn'],
                'negative' => ['cần cải thiện chất lượng'],
            ],
        ];

        return [
            'polarity' => $polarity,
            'soft_score' => $softScore,
            'confidence' => round(max($pPos, $pNeu, $pNeg), 3),
            'prob_positive' => $pPos,
            'prob_neutral' => $pNeu,
            'prob_negative' => $pNeg,
            'keywords' => $keywordBank[$aspect][$polarity] ?? ['trải nghiệm tốt'],
        ];
    }

    private function populateAiSummaries(Service $service): void
    {
        $summaries = ServiceAspectSummary::query()
            ->where('service_id', $service->id)
            ->orderByDesc('avg_score')
            ->get();

        if ($summaries->isEmpty()) {
            return;
        }

        $aspectLabels = [
            'FACILITIES_QUALITY' => 'cơ sở vật chất & tiện nghi',
            'SERVICE' => 'chất lượng phục vụ',
            'LOCATION' => 'vị trí & di chuyển',
            'PRICES' => 'mức giá',
            'FOOD_EXPERIENCE' => 'ẩm thực & bữa sáng',
            'GENERAL' => 'trải nghiệm tổng thể',
        ];

        foreach ($summaries as $s) {
            $label = $aspectLabels[$s->aspect] ?? strtolower($s->aspect);
            $posRate = $s->mention_count > 0 ? (int) round(($s->positive_count / $s->mention_count) * 100) : 0;
            $kwList = is_array($s->top_keywords) ? implode(', ', array_slice($s->top_keywords, 0, 3)) : '';

            $text = $s->avg_score >= 4.3
                ? "Khách hàng đánh giá rất tích cực về {$label} ({$posRate}% khen ngợi".($kwList !== '' ? ", nổi bật: {$kwList}" : '').').'
                : ($s->avg_score >= 3.6
                    ? "Đa số du khách hài lòng với {$label} ({$posRate}% tích cực".($kwList !== '' ? "; ghi nhận: {$kwList}" : '').').'
                    : "Một số phản hồi góp ý cần cải thiện thêm về {$label}".($kwList !== '' ? " ({$kwList})" : '').'.');

            $s->update([
                'ai_summary' => $text,
                'summarized_mention_count' => $s->mention_count,
                'summarized_at' => now(),
            ]);
        }

        $top2 = $summaries->take(2)->map(fn ($s) => $aspectLabels[$s->aspect] ?? $s->aspect)->implode(' và ');
        $lowest = $summaries->last();
        $totalReviews = Review::where('service_id', $service->id)->where('ai_status', 'completed')->where('is_hidden', false)->count();
        $rating = number_format((float) $service->rating_avg, 1);

        $caveat = ($lowest && (float) $lowest->avg_score < 4.0)
            ? ' Một vài du khách góp ý nên tối ưu thêm về '.($aspectLabels[$lowest->aspect] ?? 'trải nghiệm giờ cao điểm').'.'
            : ' Hầu hết du khách đều bày tỏ ý định quay lại hoặc giới thiệu cho bạn bè.';

        $overallSummary = "Tổng hợp từ {$totalReviews} đánh giá đã xác thực (điểm AI {$rating}/5.0): {$service->name} nhận được nhiều phản hồi tích cực nhất ở {$top2}.{$caveat}";

        $service->update([
            'ai_review_summary' => $overallSummary,
            'ai_summary_updated_at' => now(),
        ]);
    }
}

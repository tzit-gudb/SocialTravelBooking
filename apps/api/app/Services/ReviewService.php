<?php

namespace App\Services;

use App\Events\ReviewUpdated;
use App\Jobs\AnalyzeReviewSentimentJob;
use App\Models\Booking;
use App\Models\ProviderProfile;
use App\Models\Review;
use App\Models\ReviewAspectSentiment;
use App\Models\Service;
use App\Models\ServiceAspectSummary;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class ReviewService
{
    public function __construct(
        private readonly ServiceReviewSummaryService $summaryService
    ) {}

    /**
     * Get ordered aspect configuration for a given service type.
     *
     * @return array<string, array{label: string, prefix: string}>
     */
    public function getAspectConfigForType(?string $serviceType): array
    {
        $type = strtolower(trim((string) $serviceType));
        $all = (array) config('ai.service_type_aspects', []);

        return (array) ($all[$type] ?? $all['hotel'] ?? []);
    }

    /**
     * Filter & trim optional aspect comments according to service type (e.g., remove FOOD_EXPERIENCE for vehicle).
     *
     * @param  array<string, mixed>|null  $rawComments
     * @return array<string, string>|null
     */
    public function sanitizeAspectComments(?array $rawComments, ?string $serviceType): ?array
    {
        if (! is_array($rawComments) || empty($rawComments)) {
            return null;
        }

        $allowedAspects = array_keys($this->getAspectConfigForType($serviceType));
        $optionalKeys = (array) config('ai.optional_aspects', []);
        $validKeys = array_values(array_intersect($allowedAspects, $optionalKeys));

        $clean = [];
        foreach ($rawComments as $key => $value) {
            $aspectKey = strtoupper(trim((string) $key));
            if (! in_array($aspectKey, $validKeys, true)) {
                continue;
            }
            $text = trim((string) $value);
            if ($text !== '') {
                $clean[$aspectKey] = $text;
            }
        }

        return ! empty($clean) ? $clean : null;
    }

    /**
     * Build natural Vietnamese combined text from main review content and optional aspect comments
     * to feed into the ABSA 4A Production model.
     */
    public function buildAnalysisText(Review $review, ?string $serviceType = null): string
    {
        $type = $serviceType ?? $review->service?->type ?? 'hotel';
        $aspectConfig = $this->getAspectConfigForType($type);
        $segments = [];

        $mainContent = trim((string) ($review->content ?? ''));
        if ($mainContent !== '') {
            $segments[] = $mainContent;
        }

        if (is_array($review->aspect_comments)) {
            foreach ($aspectConfig as $aspectKey => $meta) {
                $text = trim((string) ($review->aspect_comments[$aspectKey] ?? ''));
                if ($text === '') {
                    continue;
                }
                $prefix = trim((string) ($meta['prefix'] ?? ''));
                $segments[] = $prefix !== '' ? "{$prefix}: {$text}" : $text;
            }
        }

        // Legacy fallback if old pros/cons exist without aspect_comments
        if (empty($review->aspect_comments)) {
            $pros = trim((string) ($review->pros ?? ''));
            $cons = trim((string) ($review->cons ?? ''));
            if ($pros !== '') {
                $segments[] = "Ưu điểm: {$pros}";
            }
            if ($cons !== '') {
                $segments[] = "Cần cải thiện: {$cons}";
            }
        }

        return trim(implode('. ', $segments));
    }

    /**
     * Du khách gửi đánh giá cho đơn đặt chỗ đã hoàn thành.
     * Hỗ trợ cả luồng AI-First mới (không cần chọn sao thủ công) và tương thích ngược với review cũ.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createReviewForBooking(User $tourist, Booking $booking, array $data): array
    {
        if ((int) $booking->user_id !== (int) $tourist->id) {
            abort(403, 'Bạn không có quyền đánh giá đơn đặt chỗ này.');
        }

        if ($booking->status !== 'completed') {
            throw ValidationException::withMessages([
                'status' => ['Chỉ có thể đánh giá sau khi chuyến đi đã được Nhà cung cấp xác nhận hoàn thành.'],
            ]);
        }

        $result = DB::transaction(function () use ($tourist, $booking, $data) {
            $lockedBooking = Booking::where('id', $booking->id)->lockForUpdate()->firstOrFail();
            $service = Service::where('id', $lockedBooking->service_id)->lockForUpdate()->first();

            $existingReview = Review::query()
                ->where('service_id', $lockedBooking->service_id)
                ->where('user_id', $tourist->id)
                ->lockForUpdate()
                ->first();

            $cleanContent = isset($data['content']) ? trim((string) $data['content']) : null;
            $cleanPros = isset($data['pros']) ? trim((string) $data['pros']) : null;
            $cleanCons = isset($data['cons']) ? trim((string) $data['cons']) : null;
            $aspectComments = $this->sanitizeAspectComments(
                is_array($data['aspect_comments'] ?? null) ? $data['aspect_comments'] : null,
                $service?->type
            );
            $images = is_array($data['images'] ?? null)
                ? array_values(array_filter(array_map('trim', $data['images'])))
                : null;

            $hasManualRating = isset($data['rating']) && is_numeric($data['rating']);

            $attributes = [
                'rating' => $hasManualRating ? (int) $data['rating'] : null,
                'ai_overall_score' => null,
                'ai_status' => $hasManualRating ? 'legacy' : 'pending',
                'ai_analyzed_at' => null,
                'is_hidden' => false,
                'cleanliness_rating' => isset($data['cleanliness_rating']) ? (int) $data['cleanliness_rating'] : null,
                'service_rating' => isset($data['service_rating']) ? (int) $data['service_rating'] : null,
                'location_rating' => isset($data['location_rating']) ? (int) $data['location_rating'] : null,
                'value_rating' => isset($data['value_rating']) ? (int) $data['value_rating'] : null,
                'content' => $cleanContent !== '' ? $cleanContent : null,
                'aspect_comments' => $aspectComments,
                'pros' => $cleanPros !== '' ? $cleanPros : null,
                'cons' => $cleanCons !== '' ? $cleanCons : null,
                'is_recommended' => array_key_exists('is_recommended', $data) ? (bool) $data['is_recommended'] : true,
                'images' => ! empty($images) ? $images : null,
            ];

            $isUpdated = false;
            if ($existingReview) {
                $existingReview->update($attributes);
                $existingReview->aspectSentiments()->delete();
                $review = $existingReview;
                $isUpdated = true;
            } else {
                $review = Review::create(array_merge($attributes, [
                    'booking_id' => $lockedBooking->id,
                    'service_id' => $lockedBooking->service_id,
                    'user_id' => $tourist->id,
                ]));
            }

            $ratingAvg = $service ? $this->recalculateServiceSummaries($service) : 0.0;

            return [
                'review' => $review->fresh([
                    'user:id,email',
                    'user.touristProfile:id,user_id,name',
                    'user.socialProfile:id,user_id,display_name,avatar_url',
                    'service:id,name,type,provider_id,rating_avg',
                    'booking:id,booking_code',
                    'aspectSentiments',
                ]),
                'rating_avg' => $ratingAvg,
                'is_updated' => $isUpdated,
            ];
        });

        $this->dispatchAiAnalysisIfEnabled($result['review']);

        $this->broadcastSafely(
            $result['review'],
            $result['is_updated'] ? 'updated' : 'created',
            $result['rating_avg']
        );

        return [
            'review' => $this->transformReview($result['review']),
            'service_rating_avg' => $result['rating_avg'],
            'is_updated' => $result['is_updated'],
        ];
    }

    /**
     * Persist ABSA model predictions for a review, recalculate per-aspect summaries and overall service score.
     *
     * @param  array<string, array<string, mixed>>  $aspectsPayload
     * @return array{ai_overall_score: float|null, service_rating_avg: float, saved_aspects: int}
     */
    public function applyAiAnalysisResult(Review $review, array $aspectsPayload, bool $triggerGeminiSummary = false): array
    {
        $txResult = DB::transaction(function () use ($review, $aspectsPayload) {
            $lockedReview = Review::where('id', $review->id)->lockForUpdate()->firstOrFail();
            $service = Service::where('id', $lockedReview->service_id)->lockForUpdate()->firstOrFail();
            $allowedAspects = array_keys($this->getAspectConfigForType($service->type));

            $lockedReview->aspectSentiments()->delete();

            $activeScores = [];
            $savedCount = 0;

            foreach ($aspectsPayload as $rawAspect => $info) {
                $aspect = strtoupper(trim((string) $rawAspect));
                if (! in_array($aspect, $allowedAspects, true) || ! is_array($info)) {
                    continue;
                }

                $polarity = strtolower(trim((string) ($info['polarity'] ?? 'none')));
                if (! in_array($polarity, ['positive', 'neutral', 'negative'], true)) {
                    // Ignore None (not mentioned) so it never pulls aspect score down to 0
                    continue;
                }

                $pPos = max(0.0, (float) ($info['prob_positive'] ?? ($polarity === 'positive' ? 1.0 : 0.0)));
                $pNeu = max(0.0, (float) ($info['prob_neutral'] ?? ($polarity === 'neutral' ? 1.0 : 0.0)));
                $pNeg = max(0.0, (float) ($info['prob_negative'] ?? ($polarity === 'negative' ? 1.0 : 0.0)));

                if (isset($info['soft_score']) && is_numeric($info['soft_score'])) {
                    $softScore = (float) $info['soft_score'];
                } else {
                    $sumPol = $pPos + $pNeu + $pNeg;
                    $softScore = $sumPol > 0
                        ? (5.0 * $pPos + 3.0 * $pNeu + 1.0 * $pNeg) / $sumPol
                        : ($polarity === 'positive' ? 5.0 : ($polarity === 'neutral' ? 3.0 : 1.0));
                }

                $softScore = round(max(1.0, min(5.0, $softScore)), 2);
                $confidence = round(max(0.0, min(1.0, (float) ($info['confidence'] ?? max($pPos, $pNeu, $pNeg)))), 3);
                $keywords = is_array($info['keywords'] ?? null)
                    ? array_values(array_slice(array_filter(array_map('trim', $info['keywords'])), 0, 5))
                    : [];

                ReviewAspectSentiment::create([
                    'review_id' => $lockedReview->id,
                    'aspect' => $aspect,
                    'polarity' => $polarity,
                    'soft_score' => $softScore,
                    'confidence' => $confidence,
                    'prob_positive' => round(min(1.0, $pPos), 3),
                    'prob_neutral' => round(min(1.0, $pNeu), 3),
                    'prob_negative' => round(min(1.0, $pNeg), 3),
                    'keywords' => ! empty($keywords) ? $keywords : null,
                ]);

                $activeScores[] = $softScore;
                $savedCount++;
            }

            $overallScore = ! empty($activeScores)
                ? round(array_sum($activeScores) / count($activeScores), 2)
                : null;

            $lockedReview->update([
                'ai_overall_score' => $overallScore,
                'rating' => $overallScore !== null
                    ? (int) max(1, min(5, round($overallScore)))
                    : $lockedReview->rating,
                'ai_status' => 'completed',
                'ai_analyzed_at' => now(),
            ]);

            $serviceRatingAvg = $this->recalculateServiceSummaries($service);

            return [
                'review' => $lockedReview->fresh(['service:id,provider_id,type,name,rating_avg', 'aspectSentiments']),
                'service' => $service->fresh(),
                'ai_overall_score' => $overallScore,
                'service_rating_avg' => $serviceRatingAvg,
                'saved_aspects' => $savedCount,
            ];
        });

        if ($triggerGeminiSummary && $txResult['service']) {
            $this->summaryService->refreshWithGeminiIfDue($txResult['service']);
        }

        $this->broadcastSafely($txResult['review'], 'ai_scored', $txResult['service_rating_avg']);

        return [
            'ai_overall_score' => $txResult['ai_overall_score'],
            'service_rating_avg' => $txResult['service_rating_avg'],
            'saved_aspects' => $txResult['saved_aspects'],
        ];
    }

    /**
     * Recompute service_aspect_summaries and services.rating_avg from public reviews.
     * Overall service rating = mean of avg_score across allowed aspects that have mentions
     * (falls back to legacy manual ratings average if no AI aspect summaries exist yet).
     */
    public function recalculateServiceSummaries(Service $service): float
    {
        $aspectConfig = $this->getAspectConfigForType($service->type);
        $allowedAspects = array_keys($aspectConfig);

        // Remove summaries for aspects no longer applicable to this service type
        ServiceAspectSummary::query()
            ->where('service_id', $service->id)
            ->whereNotIn('aspect', $allowedAspects)
            ->delete();

        $publicCompletedIds = Review::query()
            ->where('service_id', $service->id)
            ->where('is_hidden', false)
            ->where('ai_status', 'completed')
            ->pluck('id');

        if ($publicCompletedIds->isEmpty()) {
            ServiceAspectSummary::where('service_id', $service->id)->delete();

            $legacyAvg = Review::query()
                ->where('service_id', $service->id)
                ->where('is_hidden', false)
                ->whereNotNull('rating')
                ->avg('rating');

            $ratingAvg = $legacyAvg !== null ? round((float) $legacyAvg, 2) : 0.0;
            $service->update([
                'rating_avg' => $ratingAvg,
                'ai_review_summary' => null,
                'ai_summary_updated_at' => null,
            ]);

            return $ratingAvg;
        }

        $sentiments = ReviewAspectSentiment::query()
            ->whereIn('review_id', $publicCompletedIds)
            ->whereIn('aspect', $allowedAspects)
            ->get()
            ->groupBy('aspect');

        $existingSummaries = ServiceAspectSummary::query()
            ->where('service_id', $service->id)
            ->get()
            ->keyBy('aspect');

        $activeAspectScores = [];
        $activeAspectPayload = [];
        $keptAspects = [];

        foreach ($allowedAspects as $aspect) {
            $group = $sentiments->get($aspect);
            if (! $group || $group->isEmpty()) {
                continue;
            }

            $keptAspects[] = $aspect;
            $mentionCount = $group->count();
            $avgScore = round((float) $group->avg('soft_score'), 2);
            $posCount = $group->where('polarity', 'positive')->count();
            $neuCount = $group->where('polarity', 'neutral')->count();
            $negCount = $group->where('polarity', 'negative')->count();

            // Count keyword frequency across reviews for this aspect
            $kwFreq = [];
            foreach ($group as $item) {
                if (! is_array($item->keywords)) {
                    continue;
                }
                foreach ($item->keywords as $kw) {
                    $cleanKw = trim((string) $kw, " \t\n\r\0\x0B.,!?;:\"'()[]");
                    if (mb_strlen($cleanKw) < 2) {
                        continue;
                    }
                    $lower = mb_strtolower($cleanKw);
                    if (! isset($kwFreq[$lower])) {
                        $kwFreq[$lower] = ['text' => $cleanKw, 'count' => 0];
                    }
                    $kwFreq[$lower]['count']++;
                }
            }
            usort($kwFreq, fn ($a, $b) => $b['count'] <=> $a['count']);
            $topKeywords = array_map(fn ($x) => $x['text'], array_slice($kwFreq, 0, 5));

            $label = $aspectConfig[$aspect]['label'] ?? $aspect;
            $existing = $existingSummaries->get($aspect);
            $shouldKeepExistingSummary = $existing
                && ! empty($existing->ai_summary)
                && (int) $existing->summarized_mention_count === $mentionCount;

            $fallbackSummary = $this->summaryService->buildDeterministicAspectSummary(
                $label,
                $avgScore,
                $mentionCount,
                $posCount,
                $neuCount,
                $negCount,
                $topKeywords
            );

            ServiceAspectSummary::updateOrCreate(
                ['service_id' => $service->id, 'aspect' => $aspect],
                [
                    'avg_score' => $avgScore,
                    'mention_count' => $mentionCount,
                    'positive_count' => $posCount,
                    'neutral_count' => $neuCount,
                    'negative_count' => $negCount,
                    'top_keywords' => ! empty($topKeywords) ? $topKeywords : null,
                    'ai_summary' => $shouldKeepExistingSummary ? $existing->ai_summary : $fallbackSummary,
                ]
            );

            $activeAspectScores[] = $avgScore;
            $activeAspectPayload[] = [
                'aspect' => $aspect,
                'label' => $label,
                'avg_score' => $avgScore,
            ];
        }

        // Clean up any aspects that no longer have mentions
        ServiceAspectSummary::query()
            ->where('service_id', $service->id)
            ->whereNotIn('aspect', $keptAspects)
            ->delete();

        // Overall service rating = mean of active aspect scores (per finalized UX formula)
        $ratingAvg = ! empty($activeAspectScores)
            ? round(array_sum($activeAspectScores) / count($activeAspectScores), 2)
            : 0.0;

        $overallFallback = $this->summaryService->buildDeterministicOverallSummary(
            $ratingAvg,
            $publicCompletedIds->count(),
            $activeAspectPayload
        );

        $updateService = ['rating_avg' => $ratingAvg];
        if (empty($service->ai_review_summary) && $overallFallback !== '') {
            $updateService['ai_review_summary'] = $overallFallback;
            $updateService['ai_summary_updated_at'] = now();
        }
        $service->update($updateService);

        return $ratingAvg;
    }

    /**
     * Format AI aspect summary block for ServiceDetailScreen ("Tóm tắt từ AI").
     *
     * @return array<string, mixed>|null
     */
    public function formatServiceAiSummary(Service $service): ?array
    {
        $aspectConfig = $this->getAspectConfigForType($service->type);
        $allowedAspects = array_keys($aspectConfig);

        $summaries = $service->relationLoaded('aspectSummaries')
            ? $service->aspectSummaries
            : $service->aspectSummaries()->get();

        $byAspect = $summaries->keyBy('aspect');
        $aspectsOut = [];
        $activeScores = [];

        foreach ($allowedAspects as $aspect) {
            $row = $byAspect->get($aspect);
            if (! $row || (int) $row->mention_count <= 0) {
                continue;
            }

            $mentionCount = (int) $row->mention_count;
            $posCount = (int) $row->positive_count;
            $avgScore = round((float) $row->avg_score, 2);
            $activeScores[] = $avgScore;

            $aspectsOut[] = [
                'aspect' => $aspect,
                'label' => $aspectConfig[$aspect]['label'] ?? $aspect,
                'avg_score' => $avgScore,
                'mention_count' => $mentionCount,
                'positive_count' => $posCount,
                'neutral_count' => (int) $row->neutral_count,
                'negative_count' => (int) $row->negative_count,
                'positive_ratio' => (int) round(($posCount / max(1, $mentionCount)) * 100),
                'ai_summary' => $row->ai_summary,
                'top_keywords' => is_array($row->top_keywords) ? $row->top_keywords : [],
            ];
        }

        if (empty($aspectsOut)) {
            return null;
        }

        $analyzedCount = Review::query()
            ->where('service_id', $service->id)
            ->where('is_hidden', false)
            ->where('ai_status', 'completed')
            ->count();

        $overallScore = round(array_sum($activeScores) / count($activeScores), 2);
        $overallSummary = trim((string) ($service->ai_review_summary ?? ''));
        if ($overallSummary === '') {
            $overallSummary = $this->summaryService->buildDeterministicOverallSummary(
                $overallScore,
                max(1, $analyzedCount),
                $aspectsOut
            );
        }

        return [
            'overall_score' => $overallScore,
            'overall_summary' => $overallSummary,
            'analyzed_reviews_count' => $analyzedCount,
            'updated_at' => $service->ai_summary_updated_at?->toIso8601String(),
            'aspects' => $aspectsOut,
        ];
    }

    /**
     * Lấy danh sách đánh giá công khai của 1 dịch vụ (lọc ẩn vi phạm, có lọc theo sao & phân trang).
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function listPublicServiceReviews(int $serviceId, array $filters): array
    {
        $rating = $filters['rating'] ?? null;
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 1), 50);

        $query = Review::query()
            ->where('service_id', $serviceId)
            ->where('is_hidden', false)
            ->with([
                'user:id,email',
                'user.touristProfile:id,user_id,name',
                'user.socialProfile:id,user_id,display_name,avatar_url',
                'service:id,type',
                'aspectSentiments',
            ])
            ->latest('created_at');

        if (is_numeric($rating) && (int) $rating >= 1 && (int) $rating <= 5) {
            $query->where('rating', (int) $rating);
        }

        $paginated = $query->paginate($perPage);

        return [
            'data' => $paginated->getCollection()->map(fn (Review $r) => $this->transformReview($r))->values(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ];
    }

    /**
     * Nhà cung cấp dịch vụ: Danh sách đánh giá thuộc các dịch vụ của cơ sở.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function listProviderReviews(ProviderProfile $provider, array $filters): array
    {
        $replyStatus = trim((string) ($filters['reply_status'] ?? 'all'));
        $rating = $filters['rating'] ?? 'all';
        $search = trim((string) ($filters['q'] ?? ''));
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 1), 50);

        $baseQuery = Review::query()
            ->where('is_hidden', false)
            ->whereHas('service', fn ($s) => $s->where('provider_id', $provider->id));

        $stats = (clone $baseQuery)
            ->selectRaw('COUNT(*) AS total_all, SUM(CASE WHEN provider_reply IS NULL THEN 1 ELSE 0 END) AS unreplied_count, SUM(CASE WHEN provider_reply IS NOT NULL THEN 1 ELSE 0 END) AS replied_count, AVG(COALESCE(ai_overall_score, rating)) AS avg_rating')
            ->first();

        $totalAll = (int) ($stats->total_all ?? 0);
        $unrepliedCount = (int) ($stats->unreplied_count ?? 0);
        $repliedCount = (int) ($stats->replied_count ?? 0);
        $avgRating = $totalAll > 0 ? round((float) ($stats->avg_rating ?? 0), 2) : 0.0;

        $listQuery = (clone $baseQuery)
            ->with([
                'user:id,email',
                'user.touristProfile:id,user_id,name',
                'user.socialProfile:id,user_id,display_name,avatar_url',
                'service:id,name,type',
                'booking:id,booking_code,start_date,end_date',
                'aspectSentiments',
            ])
            ->latest('created_at');

        if ($replyStatus === 'unreplied') {
            $listQuery->whereNull('provider_reply');
        } elseif ($replyStatus === 'replied') {
            $listQuery->whereNotNull('provider_reply');
        }

        if (is_numeric($rating) && (int) $rating >= 1 && (int) $rating <= 5) {
            $listQuery->where('rating', (int) $rating);
        }

        if ($search !== '') {
            $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $search).'%';
            $listQuery->where(function ($sub) use ($like) {
                $sub->where('content', 'ilike', $like)
                    ->orWhereHas('service', fn ($s) => $s->where('name', 'ilike', $like))
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'ilike', $like))
                    ->orWhereHas('booking', fn ($b) => $b->where('booking_code', 'ilike', $like));
            });
        }

        $paginated = $listQuery->paginate($perPage);

        return [
            'provider_id' => $provider->id,
            'counts' => [
                'all' => $totalAll,
                'unreplied' => $unrepliedCount,
                'replied' => $repliedCount,
                'avg_rating' => $avgRating,
            ],
            'data' => $paginated->getCollection()->map(fn (Review $r) => $this->transformReview($r, true))->values(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ];
    }

    /**
     * Nhà cung cấp dịch vụ phản hồi đánh giá của du khách.
     *
     * @return array<string, mixed>
     */
    public function replyByProvider(ProviderProfile $provider, Review $review, string $replyText): array
    {
        $review->loadMissing('service:id,provider_id,name,type,rating_avg');

        if ((int) ($review->service?->provider_id ?? 0) !== (int) $provider->id) {
            abort(403, 'Bạn không có quyền phản hồi đánh giá của cơ sở khác.');
        }

        $review->update([
            'provider_reply' => trim($replyText),
            'provider_reply_at' => now(),
        ]);

        $fresh = $review->fresh([
            'user:id,email',
            'user.touristProfile:id,user_id,name',
            'user.socialProfile:id,user_id,display_name,avatar_url',
            'service:id,name,type,provider_id,rating_avg',
            'booking:id,booking_code,start_date,end_date',
            'aspectSentiments',
        ]);

        $this->broadcastSafely($fresh, 'replied', (float) ($fresh->service?->rating_avg ?? 0));

        return $this->transformReview($fresh, true);
    }

    /**
     * @return array<string, mixed>
     */
    public function transformReview(Review $r, bool $includeBookingAndService = false): array
    {
        $serviceType = $r->relationLoaded('service') && $r->service ? $r->service->type : null;
        $aspectConfig = $this->getAspectConfigForType($serviceType);

        $aspectSentiments = [];
        if ($r->relationLoaded('aspectSentiments')) {
            foreach ($r->aspectSentiments as $sent) {
                $aspectSentiments[] = [
                    'aspect' => $sent->aspect,
                    'label' => $aspectConfig[$sent->aspect]['label'] ?? $sent->aspect,
                    'polarity' => $sent->polarity,
                    'soft_score' => round((float) $sent->soft_score, 2),
                    'confidence' => round((float) $sent->confidence, 3),
                    'keywords' => is_array($sent->keywords) ? $sent->keywords : [],
                ];
            }
        }

        $payload = [
            'id' => $r->id,
            'booking_id' => $r->booking_id,
            'service_id' => $r->service_id,
            'user_id' => $r->user_id,
            'rating' => $r->rating !== null ? (int) $r->rating : null,
            'ai_overall_score' => $r->ai_overall_score !== null ? round((float) $r->ai_overall_score, 2) : null,
            'ai_status' => (string) ($r->ai_status ?? 'pending'),
            'cleanliness_rating' => $r->cleanliness_rating ? (int) $r->cleanliness_rating : null,
            'service_rating' => $r->service_rating ? (int) $r->service_rating : null,
            'location_rating' => $r->location_rating ? (int) $r->location_rating : null,
            'value_rating' => $r->value_rating ? (int) $r->value_rating : null,
            'content' => $r->content,
            'aspect_comments' => is_array($r->aspect_comments) ? $r->aspect_comments : null,
            'aspect_sentiments' => $aspectSentiments,
            'pros' => $r->pros,
            'cons' => $r->cons,
            'is_recommended' => (bool) ($r->is_recommended ?? true),
            'images' => is_array($r->images) ? $r->images : [],
            'provider_reply' => $r->provider_reply,
            'provider_reply_at' => $r->provider_reply_at?->toIso8601String(),
            'created_at' => $r->created_at?->toIso8601String(),
            'user' => $r->relationLoaded('user') && $r->user ? [
                'id' => $r->user->id,
                'name' => $r->user->name,
                'avatar_url' => $r->user->avatar_url,
            ] : null,
        ];

        if ($includeBookingAndService) {
            $payload['service'] = $r->relationLoaded('service') && $r->service ? [
                'id' => $r->service->id,
                'name' => $r->service->name,
                'type' => $r->service->type,
            ] : null;
            $payload['booking'] = $r->relationLoaded('booking') && $r->booking ? [
                'id' => $r->booking->id,
                'booking_code' => $r->booking->booking_code,
                'start_date' => $r->booking->start_date?->format('Y-m-d'),
                'end_date' => $r->booking->end_date?->format('Y-m-d'),
            ] : null;
        }

        return $payload;
    }

    /**
     * Hook for Phase B (AnalyzeReviewSentimentJob). Runs silently in background queue when AI service is enabled.
     */
    private function dispatchAiAnalysisIfEnabled(?Review $review): void
    {
        if (! $review || ! config('ai.enabled', false)) {
            return;
        }

        $jobClass = AnalyzeReviewSentimentJob::class;
        if (class_exists($jobClass)) {
            $jobClass::dispatch($review->id);
        }
    }

    private function broadcastSafely(?Review $review, string $action, float $ratingAvg): void
    {
        if (! $review) {
            return;
        }

        try {
            ReviewUpdated::dispatch($review, $action, $ratingAvg);
        } catch (\Throwable $e) {
            Log::warning("Không thể phát sự kiện realtime ReviewUpdated ({$action}): ".$e->getMessage(), [
                'review_id' => $review->id,
            ]);
        }
    }
}

<?php

namespace App\Services;

use App\Models\Review;
use App\Models\Service;
use App\Models\ServiceAspectSummary;
use Illuminate\Support\Facades\Log;

class ServiceReviewSummaryService
{
    public function __construct(
        private readonly GeminiClientService $geminiClient
    ) {}

    /**
     * Build an instant, zero-token deterministic summary from ABSA statistics and top keywords.
     * Always available immediately after ABSA scoring and used as a safe fallback if Gemini is unavailable.
     *
     * @param  array<int, string>  $topKeywords
     */
    public function buildDeterministicAspectSummary(
        string $aspectLabel,
        float $avgScore,
        int $mentionCount,
        int $positiveCount,
        int $neutralCount,
        int $negativeCount,
        array $topKeywords = []
    ): string {
        if ($mentionCount <= 0) {
            return '';
        }

        $posPct = (int) round(($positiveCount / $mentionCount) * 100);
        $negPct = (int) round(($negativeCount / $mentionCount) * 100);

        if ($avgScore >= 4.2) {
            $lead = "Đa số khách đánh giá rất tích cực về {$aspectLabel} ({$positiveCount}/{$mentionCount} lượt khen, {$posPct}%).";
        } elseif ($avgScore >= 3.4) {
            $lead = "{$aspectLabel} nhận được phản hồi khá tích cực ({$positiveCount} khen, {$neutralCount} trung lập, {$negativeCount} góp ý).";
        } elseif ($avgScore >= 2.5) {
            $lead = "Ý kiến về {$aspectLabel} còn đan xen giữa hài lòng và góp ý cần cải thiện ({$mentionCount} lượt đề cập).";
        } else {
            $lead = "Nhiều khách hàng chưa hài lòng về {$aspectLabel} ({$negativeCount}/{$mentionCount} lượt góp ý, {$negPct}%).";
        }

        $cleanKeywords = array_values(array_filter(array_map('trim', $topKeywords)));
        if (! empty($cleanKeywords)) {
            $kwStr = implode(', ', array_slice($cleanKeywords, 0, 4));
            $lead .= " Điểm được nhắc nhiều: {$kwStr}.";
        }

        return $lead;
    }

    /**
     * Build an instant deterministic overall service overview from aspect summaries.
     *
     * @param  array<int, array<string, mixed>>  $aspectItems
     */
    public function buildDeterministicOverallSummary(float $overallScore, int $reviewCount, array $aspectItems): string
    {
        if (empty($aspectItems)) {
            return '';
        }

        $sorted = $aspectItems;
        usort($sorted, fn ($a, $b) => ($b['avg_score'] <=> $a['avg_score']));

        $strongest = $sorted[0] ?? null;
        $weakest = count($sorted) > 1 ? $sorted[count($sorted) - 1] : null;

        $parts = ["Tổng hợp từ {$reviewCount} đánh giá thực tế đạt {$overallScore}/5.0."];
        if ($strongest && $strongest['avg_score'] >= 3.8) {
            $parts[] = "Điểm mạnh nổi bật nhất là {$strongest['label']} ({$strongest['avg_score']}/5).";
        }
        if ($weakest && $weakest['avg_score'] < 3.6 && $weakest['aspect'] !== ($strongest['aspect'] ?? null)) {
            $parts[] = "Khía cạnh khách lưu ý nhiều nhất là {$weakest['label']} ({$weakest['avg_score']}/5).";
        }

        return implode(' ', $parts);
    }

    /**
     * Decide whether a service should refresh its natural-language Gemini aspect summaries.
     * Milestones: 1, 2, 3, 5, 10 mentions, then every +5 new mentions to save tokens.
     */
    public function shouldRefreshWithGemini(Service $service, bool $force = false): bool
    {
        if (! config('ai.summary_gemini_enabled', true)) {
            return false;
        }

        if (empty(config('services.gemini.api_key'))) {
            return false;
        }

        if ($force) {
            return true;
        }

        $summaries = $service->aspectSummaries()->get();
        if ($summaries->isEmpty()) {
            return false;
        }

        $milestones = [1, 2, 3, 5, 10];
        foreach ($summaries as $summary) {
            $current = (int) $summary->mention_count;
            $prev = (int) $summary->summarized_mention_count;
            if ($current <= $prev) {
                continue;
            }
            if ($prev === 0 || in_array($current, $milestones, true) || ($current - $prev) >= 5) {
                return true;
            }
        }

        return false;
    }

    /**
     * Refresh natural-language Vietnamese summaries for all active aspects of a service
     * in ONE single Gemini Structured JSON call, cached in PostgreSQL.
     */
    public function refreshWithGeminiIfDue(Service $service, bool $force = false): bool
    {
        if (! $this->shouldRefreshWithGemini($service, $force)) {
            return false;
        }

        $serviceType = (string) ($service->type ?: 'hotel');
        $aspectConfig = config("ai.service_type_aspects.{$serviceType}", config('ai.service_type_aspects.hotel', []));
        $allowedKeys = array_keys($aspectConfig);

        $summaries = ServiceAspectSummary::query()
            ->where('service_id', $service->id)
            ->whereIn('aspect', $allowedKeys)
            ->where('mention_count', '>', 0)
            ->get()
            ->keyBy('aspect');

        if ($summaries->isEmpty()) {
            return false;
        }

        $recentReviews = Review::query()
            ->where('service_id', $service->id)
            ->where('is_hidden', false)
            ->where('ai_status', 'completed')
            ->with('aspectSentiments')
            ->latest('ai_analyzed_at')
            ->limit(25)
            ->get();

        if ($recentReviews->isEmpty()) {
            return false;
        }

        // Group real customer snippets by aspect (max 15 snippets/aspect)
        $evidenceLines = [];
        foreach ($summaries as $aspect => $summary) {
            $label = $aspectConfig[$aspect]['label'] ?? $aspect;
            $snippets = [];
            foreach ($recentReviews as $rev) {
                $sent = $rev->aspectSentiments->firstWhere('aspect', $aspect);
                if (! $sent) {
                    continue;
                }
                $aspectText = is_array($rev->aspect_comments) ? trim((string) ($rev->aspect_comments[$aspect] ?? '')) : '';
                $snippet = $aspectText !== '' ? $aspectText : trim((string) ($rev->content ?? ''));
                if ($snippet !== '') {
                    $snippets[] = "[{$sent->polarity}, {$sent->soft_score}/5] ".mb_substr($snippet, 0, 220);
                }
                if (count($snippets) >= 12) {
                    break;
                }
            }
            if (! empty($snippets)) {
                $evidenceLines[] = "KHÍA CẠNH {$aspect} ({$label}) — Điểm TB: {$summary->avg_score}/5 ({$summary->positive_count} khen, {$summary->neutral_count} trung lập, {$summary->negative_count} chê):\n- "
                    .implode("\n- ", $snippets);
            }
        }

        if (empty($evidenceLines)) {
            return false;
        }

        $aspectProperties = [];
        foreach ($summaries->keys() as $aspKey) {
            $aspectProperties[$aspKey] = ['type' => 'STRING'];
        }

        $schema = [
            'type' => 'OBJECT',
            'properties' => [
                'overall_summary' => ['type' => 'STRING'],
                'aspect_summaries' => [
                    'type' => 'OBJECT',
                    'properties' => $aspectProperties,
                ],
            ],
            'required' => ['overall_summary', 'aspect_summaries'],
        ];

        $systemInstruction = 'Bạn là hệ thống tóm tắt đánh giá khách hàng du lịch khách quan bằng tiếng Việt. '
            .'CHỈ dựa trên các nhận xét thực tế được cung cấp, tuyệt đối không bịa thêm chi tiết không có trong dữ liệu. '
            .'Mỗi khía cạnh viết 1–2 câu ngắn gọn, trung lập, nêu rõ điểm khách khen và điểm khách góp ý (nếu có) để người dùng mới hiểu vì sao đạt mức điểm đó.';

        $userPrompt = "Dịch vụ: {$service->name} (Loại: {$serviceType})\nĐiểm tổng hợp: {$service->rating_avg}/5.0\n\n"
            .implode("\n\n", $evidenceLines);

        try {
            $res = $this->geminiClient->generateStructuredJson(
                $systemInstruction,
                $userPrompt,
                $schema,
                1024,
                0.25
            );

            $json = $res['json'] ?? [];
            $overall = trim((string) ($json['overall_summary'] ?? ''));
            $aspectTexts = is_array($json['aspect_summaries'] ?? null) ? $json['aspect_summaries'] : [];

            $now = now();
            if ($overall !== '') {
                $service->update([
                    'ai_review_summary' => $overall,
                    'ai_summary_updated_at' => $now,
                ]);
            }

            foreach ($summaries as $aspect => $summary) {
                $txt = trim((string) ($aspectTexts[$aspect] ?? ''));
                if ($txt !== '') {
                    $summary->update([
                        'ai_summary' => $txt,
                        'summarized_mention_count' => $summary->mention_count,
                        'summarized_at' => $now,
                    ]);
                }
            }

            return true;
        } catch (\Throwable $e) {
            Log::warning('Không thể cập nhật tóm tắt khía cạnh bằng Gemini (giữ bản fallback Tầng 1): '.$e->getMessage(), [
                'service_id' => $service->id,
            ]);

            return false;
        }
    }
}

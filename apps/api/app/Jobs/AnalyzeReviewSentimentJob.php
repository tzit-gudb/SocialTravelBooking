<?php

namespace App\Jobs;

use App\Events\ContentReportCreated;
use App\Models\ContentReport;
use App\Models\Review;
use App\Services\AiClientService;
use App\Services\ReviewService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

class AnalyzeReviewSentimentJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 2;

    public int $backoff = 10;

    public function __construct(public readonly int $reviewId) {}

    public function handle(AiClientService $aiClient, ReviewService $reviewService): void
    {
        $review = Review::with('service:id,type,name,provider_id,rating_avg')->find($this->reviewId);
        if (! $review || ! $review->service) {
            return;
        }

        $analysisText = $reviewService->buildAnalysisText($review, $review->service->type);
        if ($analysisText === '') {
            $review->update(['ai_status' => 'completed', 'ai_analyzed_at' => now()]);

            return;
        }

        $review->update(['ai_status' => 'processing']);

        // 1. Silent Auto-Moderation check (review context has a safer flag threshold to avoid false flags on harsh reviews)
        $modResult = $aiClient->predictModeration($analysisText, 'review', 10);
        if (is_array($modResult)) {
            $action = strtoupper((string) ($modResult['action'] ?? 'APPROVE'));
            $label = strtoupper((string) ($modResult['label'] ?? 'CLEAN'));
            $toxicProb = (float) ($modResult['toxic_prob'] ?? 0.0);

            if ($action === 'AUTO_HIDE' || $action === 'FLAG_REVIEW_ADMIN') {
                $isAutoHide = $action === 'AUTO_HIDE';
                if ($isAutoHide) {
                    $review->update(['is_hidden' => true]);
                }

                $report = ContentReport::create([
                    'reporter_id' => null,
                    'reportable_type' => 'review',
                    'reportable_id' => $review->id,
                    'reason' => sprintf(
                        'AI tự động phát hiện đánh giá có dấu hiệu %s (xác suất độc hại: %.1f%%).',
                        $label === 'HATE' ? 'ngôn từ thù ghét (HATE)' : 'xúc phạm (OFFENSIVE)',
                        $toxicProb * 100
                    ),
                    'status' => $isAutoHide ? 'resolved_hidden' : 'pending',
                    'source' => 'ai_moderation',
                    'ai_label' => $label,
                    'ai_toxic_prob' => round($toxicProb, 3),
                    'resolved_at' => $isAutoHide ? now() : null,
                    'resolution_note' => $isAutoHide ? 'Hệ thống AI tự động ẩn do mức độ vi phạm nghiêm trọng.' : null,
                ]);

                try {
                    ContentReportCreated::dispatch($report);
                } catch (\Throwable $e) {
                    Log::warning('Không thể phát ContentReportCreated cho review: '.$e->getMessage());
                }

                if ($isAutoHide) {
                    $review->update(['ai_status' => 'completed', 'ai_analyzed_at' => now()]);
                    $reviewService->recalculateServiceSummaries($review->service);

                    return;
                }
            }
        }

        // 2. ABSA 4A Ensemble scoring (100% self-hosted ONNX, no external LLM dependency)
        $absaResult = $aiClient->predictAbsa($analysisText, (string) $review->service->type);
        if (! is_array($absaResult) || ! is_array($absaResult['aspects'] ?? null)) {
            $review->update(['ai_status' => 'failed']);

            return;
        }

        $reviewService->applyAiAnalysisResult($review, $absaResult['aspects'], triggerGeminiSummary: false);
    }
}

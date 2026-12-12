<?php

namespace App\Console\Commands;

use App\Jobs\AnalyzeReviewSentimentJob;
use App\Models\Review;
use App\Services\AiClientService;
use Illuminate\Console\Command;

class AnalyzePendingReviewsCommand extends Command
{
    protected $signature = 'ai:analyze-pending-reviews
                            {--all : Phân tích lại cả các review đang có nội dung văn bản (kể cả legacy)}
                            {--review= : Chỉ định một review ID cụ thể}';

    protected $description = 'Chạy phân tích AI ABSA + Kiểm duyệt cho các đánh giá đang chờ (pending/failed) chưa được chấm điểm.';

    public function handle(AiClientService $aiClient): int
    {
        if (! $aiClient->isEnabled()) {
            $this->error('AI_SERVICE_ENABLED đang tắt. Vui lòng bật AI_SERVICE_ENABLED=true trong apps/api/.env.');

            return self::FAILURE;
        }

        if (! $aiClient->health()) {
            $this->error('Không thể kết nối tới AI Microservice tại '.$aiClient->baseUrl().'. Hãy chắc chắn đã chạy apps/ai-service.');

            return self::FAILURE;
        }

        $query = Review::query()->where('is_hidden', false);

        if ($this->option('review')) {
            $query->where('id', (int) $this->option('review'));
        } elseif ($this->option('all')) {
            $query->where(function ($q) {
                $q->whereNotNull('content')->orWhereNotNull('aspect_comments');
            });
        } else {
            $query->whereIn('ai_status', ['pending', 'failed']);
        }

        $reviews = $query->orderBy('id')->get();
        if ($reviews->isEmpty()) {
            $this->info('Không có đánh giá nào cần phân tích.');

            return self::SUCCESS;
        }

        $this->info("Tìm thấy {$reviews->count()} đánh giá cần phân tích AI...");

        foreach ($reviews as $review) {
            app()->call([new AnalyzeReviewSentimentJob($review->id), 'handle']);
            $review->refresh();
            $this->line(sprintf(
                '  - Review #%d (Service #%d): status=%s | ai_overall_score=%s',
                $review->id,
                $review->service_id,
                $review->ai_status ?? 'null',
                $review->ai_overall_score !== null ? number_format((float) $review->ai_overall_score, 2) : 'null'
            ));
        }

        $this->info('Hoàn tất phân tích AI và cập nhật tóm tắt dịch vụ!');

        return self::SUCCESS;
    }
}

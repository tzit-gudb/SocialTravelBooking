<?php

namespace App\Jobs;

use App\Events\ContentReportCreated;
use App\Models\Comment;
use App\Models\ContentReport;
use App\Models\Post;
use App\Services\AiClientService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

class ModerateSocialContentJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 2;

    public int $backoff = 10;

    public function __construct(
        public readonly string $targetType, // 'post' | 'comment'
        public readonly int $targetId
    ) {}

    public function handle(AiClientService $aiClient): void
    {
        $model = $this->targetType === 'comment'
            ? Comment::find($this->targetId)
            : Post::find($this->targetId);

        if (! $model || $model->is_hidden) {
            return;
        }

        $text = trim((string) ($model->content ?? ''));
        if ($text === '') {
            return;
        }

        $mod = $aiClient->predictModeration($text, 'social', 10);
        if (! is_array($mod)) {
            return;
        }

        $action = strtoupper((string) ($mod['action'] ?? 'APPROVE'));
        $label = strtoupper((string) ($mod['label'] ?? 'CLEAN'));
        $toxicProb = (float) ($mod['toxic_prob'] ?? 0.0);

        if ($action !== 'AUTO_HIDE' && $action !== 'FLAG_REVIEW_ADMIN') {
            return;
        }

        $isAutoHide = $action === 'AUTO_HIDE';
        if ($isAutoHide) {
            $model->update(['is_hidden' => true]);
            if ($this->targetType === 'comment' && $model->post_id) {
                Post::where('id', $model->post_id)->where('comments_count', '>', 0)->decrement('comments_count');
            }
        }

        $report = ContentReport::create([
            'reporter_id' => null,
            'reportable_type' => $this->targetType,
            'reportable_id' => $model->id,
            'reason' => sprintf(
                '%s %s có dấu hiệu %s (xác suất độc hại: %.1f%%).',
                $isAutoHide ? '[AI tự động tạm ẩn]' : '[AI cảnh báo kiểm duyệt]',
                $this->targetType === 'comment' ? 'Bình luận' : 'Bài viết',
                $label === 'HATE' ? 'ngôn từ thù ghét (HATE)' : 'xúc phạm (OFFENSIVE)',
                $toxicProb * 100
            ),
            'status' => 'pending',
            'source' => 'ai_moderation',
            'ai_label' => $label,
            'ai_toxic_prob' => round($toxicProb, 3),
            'resolved_at' => null,
            'resolution_note' => null,
        ]);

        try {
            ContentReportCreated::dispatch($report);
        } catch (\Throwable $e) {
            Log::warning('Không thể phát ContentReportCreated (Social): '.$e->getMessage());
        }
    }
}

<?php

namespace App\Console\Commands;

use App\Models\Booking;
use App\Services\TransactionalMailService;
use Illuminate\Console\Command;

class SendPostTripReviewPromptsCommand extends Command
{
    protected $signature = 'mail:send-review-prompts {--hours=3 : Hours after trip completion before inviting a review}';

    protected $description = 'Gửi email mời đánh giá dịch vụ sau khi hoàn thành chuyến đi 3 giờ (chống gửi trùng bằng review_prompt_sent_at)';

    public function handle(TransactionalMailService $mailService): int
    {
        $hours = max(0, (int) $this->option('hours'));
        $cutoff = now()->subHours($hours);

        $bookings = Booking::query()
            ->where('status', 'completed')
            ->whereNull('review_prompt_sent_at')
            ->whereDoesntHave('review')
            ->where(function ($query) use ($cutoff) {
                $query->where('completed_at', '<=', $cutoff)
                    ->orWhere(function ($fallback) use ($cutoff) {
                        $fallback->whereNull('completed_at')
                            ->where('updated_at', '<=', $cutoff);
                    });
            })
            ->with([
                'user:id,email',
                'service:id,name',
                'provider:id,business_name',
            ])
            ->get();

        $sentCount = 0;

        foreach ($bookings as $booking) {
            if ($mailService->sendPostTripReviewPrompt($booking)) {
                $booking->update(['review_prompt_sent_at' => now()]);
                $sentCount++;
            }
        }

        $this->info("Đã đưa {$sentCount} email mời đánh giá sau chuyến đi vào hàng đợi.");

        return self::SUCCESS;
    }
}

<?php

namespace App\Events;

use App\Models\Review;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Immediate broadcast so Provider sidebar badges, dashboard, and review list
 * update instantaneously when tourists post/update reviews or AI completes scoring.
 */
class ReviewUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public string $action;

    public int $reviewId;

    public int $bookingId;

    public int $serviceId;

    public int $providerId;

    public ?int $rating;

    public ?float $aiOverallScore;

    public float $serviceRatingAvg;

    public function __construct(Review $review, string $action = 'created', float $serviceRatingAvg = 0.0)
    {
        $review->loadMissing('service:id,provider_id,rating_avg');

        $this->action = $action;
        $this->reviewId = (int) $review->id;
        $this->bookingId = (int) $review->booking_id;
        $this->serviceId = (int) $review->service_id;
        $this->providerId = (int) ($review->service?->provider_id ?? 0);
        $this->rating = $review->rating !== null ? (int) $review->rating : null;
        $this->aiOverallScore = $review->ai_overall_score !== null ? round((float) $review->ai_overall_score, 2) : null;
        $this->serviceRatingAvg = $serviceRatingAvg > 0
            ? $serviceRatingAvg
            : round((float) ($review->service?->rating_avg ?? 0), 2);
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        $channels = [
            new Channel("service.{$this->serviceId}.reviews"),
        ];

        if ($this->providerId > 0) {
            $channels[] = new PrivateChannel("provider.{$this->providerId}");
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return 'review.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'action' => $this->action,
            'review_id' => $this->reviewId,
            'booking_id' => $this->bookingId,
            'service_id' => $this->serviceId,
            'provider_id' => $this->providerId,
            'rating' => $this->rating,
            'ai_overall_score' => $this->aiOverallScore,
            'service_rating_avg' => $this->serviceRatingAvg,
        ];
    }
}

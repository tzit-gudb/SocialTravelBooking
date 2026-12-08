<?php

namespace App\Events;

use App\Models\Coupon;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Queued broadcast: supports fan-out coupon grants to many users without
 * blocking the admin HTTP request.
 */
class CouponGranted implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $userId;

    public int $couponId;

    public string $code;

    public string $type;

    public float $discountValue;

    public ?float $minOrderAmount;

    public ?string $validUntil;

    public ?string $note;

    public string $grantedAt;

    public function __construct(int $userId, Coupon $coupon, ?string $note = null)
    {
        $this->userId = $userId;
        $this->couponId = (int) $coupon->id;
        $this->code = (string) $coupon->code;
        $this->type = (string) $coupon->type;
        $this->discountValue = (float) $coupon->discount_value;
        $this->minOrderAmount = $coupon->min_order_amount !== null ? (float) $coupon->min_order_amount : null;
        $this->validUntil = $coupon->valid_until?->toIso8601String();
        $this->note = $note;
        $this->grantedAt = now()->toIso8601String();
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("user.{$this->userId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'coupon.granted';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'user_id' => $this->userId,
            'coupon_id' => $this->couponId,
            'code' => $this->code,
            'type' => $this->type,
            'discount_value' => $this->discountValue,
            'min_order_amount' => $this->minOrderAmount,
            'valid_until' => $this->validUntil,
            'note' => $this->note,
            'granted_at' => $this->grantedAt,
        ];
    }
}

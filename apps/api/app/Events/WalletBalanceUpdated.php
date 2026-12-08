<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class WalletBalanceUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $providerId;

    public float $balance;

    public float $lockedBalance;

    public float $delta;

    public string $type;

    public ?string $referenceId;

    public ?string $note;

    public string $updatedAt;

    public function __construct(
        int $providerId,
        float $balance,
        float $lockedBalance,
        float $delta = 0.0,
        string $type = 'updated',
        ?string $referenceId = null,
        ?string $note = null
    ) {
        $this->providerId = $providerId;
        $this->balance = round($balance, 2);
        $this->lockedBalance = round($lockedBalance, 2);
        $this->delta = round($delta, 2);
        $this->type = $type;
        $this->referenceId = $referenceId;
        $this->note = $note;
        $this->updatedAt = now()->toIso8601String();
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("provider.{$this->providerId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'wallet.balance.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'provider_id' => $this->providerId,
            'balance' => $this->balance,
            'locked_balance' => $this->lockedBalance,
            'delta' => $this->delta,
            'type' => $this->type,
            'reference_id' => $this->referenceId,
            'note' => $this->note,
            'updated_at' => $this->updatedAt,
        ];
    }
}

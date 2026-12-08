<?php

namespace App\Events;

use App\Enums\ProviderStatus;
use App\Models\ProviderProfile;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class KycStatusUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $providerId;

    public int $userId;

    public string $businessName;

    public string $status;

    public string $action;

    public ?string $rejectionReason;

    public int $pendingCount;

    public function __construct(ProviderProfile $profile, string $action = 'updated')
    {
        $this->providerId = (int) $profile->id;
        $this->userId = (int) $profile->user_id;
        $this->businessName = (string) $profile->business_name;
        $this->status = (string) $profile->status;
        $this->action = $action;
        $this->rejectionReason = $profile->rejection_reason;
        $this->pendingCount = ProviderProfile::query()
            ->where('status', ProviderStatus::Pending->value)
            ->count();
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('admin.operations'),
            new PrivateChannel("provider.{$this->providerId}"),
            new PrivateChannel("user.{$this->userId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'kyc.status.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'provider_id' => $this->providerId,
            'user_id' => $this->userId,
            'business_name' => $this->businessName,
            'status' => $this->status,
            'action' => $this->action,
            'rejection_reason' => $this->rejectionReason,
            'pending_count' => $this->pendingCount,
        ];
    }
}

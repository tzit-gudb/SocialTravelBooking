<?php

namespace App\Events;

use App\Enums\ServiceStatus;
use App\Models\Service;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ServiceModerationUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $serviceId;

    public int $providerId;

    public string $serviceName;

    public string $status;

    public string $action;

    public ?string $rejectionReason;

    public int $pendingCount;

    public function __construct(Service $service, string $action = 'updated')
    {
        $this->serviceId = (int) $service->id;
        $this->providerId = (int) $service->provider_id;
        $this->serviceName = (string) $service->name;
        $this->status = (string) $service->status;
        $this->action = $action;
        $this->rejectionReason = $service->rejection_reason;
        $this->pendingCount = Service::query()
            ->where('status', ServiceStatus::PendingReview->value)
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
        ];
    }

    public function broadcastAs(): string
    {
        return 'service.moderation.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'service_id' => $this->serviceId,
            'provider_id' => $this->providerId,
            'service_name' => $this->serviceName,
            'status' => $this->status,
            'action' => $this->action,
            'rejection_reason' => $this->rejectionReason,
            'pending_count' => $this->pendingCount,
        ];
    }
}

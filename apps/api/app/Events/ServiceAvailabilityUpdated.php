<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ServiceAvailabilityUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $serviceId;

    public ?int $roomTypeId;

    public ?string $startDate;

    public ?string $endDate;

    public string $reason;

    public string $updatedAt;

    public function __construct(
        int $serviceId,
        ?int $roomTypeId = null,
        ?string $startDate = null,
        ?string $endDate = null,
        string $reason = 'updated'
    ) {
        $this->serviceId = $serviceId;
        $this->roomTypeId = $roomTypeId;
        $this->startDate = $startDate;
        $this->endDate = $endDate;
        $this->reason = $reason;
        $this->updatedAt = now()->toIso8601String();
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new Channel("service.{$this->serviceId}.availability"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'service.availability.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'service_id' => $this->serviceId,
            'room_type_id' => $this->roomTypeId,
            'start_date' => $this->startDate,
            'end_date' => $this->endDate,
            'reason' => $this->reason,
            'updated_at' => $this->updatedAt,
        ];
    }
}

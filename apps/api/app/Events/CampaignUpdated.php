<?php

namespace App\Events;

use App\Models\HolidayCampaign;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class CampaignUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public ?int $campaignId;

    public string $action;

    public ?string $status;

    public int $openCount;

    public function __construct(?HolidayCampaign $campaign = null, string $action = 'updated')
    {
        $this->campaignId = $campaign ? (int) $campaign->id : null;
        $this->action = $action;
        $this->status = $campaign?->status;
        $this->openCount = HolidayCampaign::query()
            ->where('status', 'active')
            ->where('ends_at', '>=', now())
            ->count();
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('admin.operations'),
            new Channel('campaigns.updates'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'campaign.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'campaign_id' => $this->campaignId,
            'action' => $this->action,
            'status' => $this->status,
            'open_count' => $this->openCount,
        ];
    }
}

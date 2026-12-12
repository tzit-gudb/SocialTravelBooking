<?php

namespace App\Events;

use App\Models\ContentReport;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ContentReportUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $reportId;

    public string $action;

    public string $status;

    public int $pendingCount;

    public function __construct(ContentReport $report, string $action = 'resolved')
    {
        $this->reportId = (int) $report->id;
        $this->action = $action;
        $this->status = (string) $report->status;
        $this->pendingCount = ContentReport::query()
            ->where('status', 'pending')
            ->count();
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('admin.operations'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'content.report.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'report_id' => $this->reportId,
            'action' => $this->action,
            'status' => $this->status,
            'pending_count' => $this->pendingCount,
        ];
    }
}

<?php

namespace App\Events;

use App\Models\ContentReport;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ContentReportCreated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $reportId;

    public string $targetType;

    public int $targetId;

    public string $reason;

    public string $status;

    public int $pendingCount;

    public ?string $createdAt;

    public function __construct(ContentReport $report)
    {
        $this->reportId = (int) $report->id;
        $this->targetType = (string) ($report->reportable_type ?? 'post');
        $this->targetId = (int) ($report->reportable_id ?? 0);
        $this->reason = (string) $report->reason;
        $this->status = (string) ($report->status ?? 'pending');
        $this->pendingCount = ContentReport::query()
            ->where('status', 'pending')
            ->count();
        $this->createdAt = $report->created_at?->toIso8601String();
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
        return 'content.report.created';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'report_id' => $this->reportId,
            'target_type' => $this->targetType,
            'target_id' => $this->targetId,
            'reason' => $this->reason,
            'status' => $this->status,
            'pending_count' => $this->pendingCount,
            'created_at' => $this->createdAt,
        ];
    }
}

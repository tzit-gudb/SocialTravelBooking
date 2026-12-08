<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Instant broadcast: pushes step-by-step AI progress updates directly to Reverb
 * while long-running Gemini tool-calling / itinerary generation requests are executing.
 */
class AiProgressUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $userId;

    public string $feature;

    public string $requestId;

    public ?int $sessionId;

    public string $stage;

    public string $label;

    public ?string $detail;

    public int $step;

    public string $timestamp;

    public function __construct(
        int $userId,
        string $feature,
        string $requestId,
        string $stage,
        string $label,
        ?string $detail = null,
        int $step = 1,
        ?int $sessionId = null
    ) {
        $this->userId = $userId;
        $this->feature = $feature;
        $this->requestId = $requestId;
        $this->sessionId = $sessionId;
        $this->stage = $stage;
        $this->label = $label;
        $this->detail = $detail;
        $this->step = $step;
        $this->timestamp = now()->toIso8601String();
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
        return 'ai.progress.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'feature' => $this->feature,
            'request_id' => $this->requestId,
            'session_id' => $this->sessionId,
            'stage' => $this->stage,
            'label' => $this->label,
            'detail' => $this->detail,
            'step' => $this->step,
            'timestamp' => $this->timestamp,
        ];
    }
}

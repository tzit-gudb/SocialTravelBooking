<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ChatMessageSent implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<string, mixed>  $message
     * @param  array<string, mixed>  $conversationSummary
     */
    public function __construct(
        public readonly int $touristId,
        public readonly int $providerId,
        public readonly int $conversationId,
        public readonly array $message,
        public readonly array $conversationSummary,
        public readonly int $touristTotalUnread,
        public readonly int $providerTotalUnread
    ) {}

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("user.{$this->touristId}"),
            new PrivateChannel("provider.{$this->providerId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'chat.message.sent';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'conversation_id' => $this->conversationId,
            'message' => $this->message,
            'conversation' => $this->conversationSummary,
            'tourist_unread_total' => $this->touristTotalUnread,
            'provider_unread_total' => $this->providerTotalUnread,
        ];
    }
}

<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Queued broadcast: high-frequency social interactions (likes/comments)
 * are offloaded to the queue worker so HTTP responses stay fast.
 */
class PostInteractionUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $postId;

    public string $action;

    public int $likesCount;

    public int $commentsCount;

    /** @var array<string, mixed>|null */
    public ?array $comment;

    /**
     * @param  array<string, mixed>|null  $comment
     */
    public function __construct(
        int $postId,
        string $action,
        int $likesCount,
        int $commentsCount,
        ?array $comment = null
    ) {
        $this->postId = $postId;
        $this->action = $action;
        $this->likesCount = $likesCount;
        $this->commentsCount = $commentsCount;
        $this->comment = $comment;
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new Channel("post.{$this->postId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'post.interaction.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'post_id' => $this->postId,
            'action' => $this->action,
            'likes_count' => $this->likesCount,
            'comments_count' => $this->commentsCount,
            'comment' => $this->comment,
        ];
    }
}

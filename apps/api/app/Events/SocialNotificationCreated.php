<?php

namespace App\Events;

use App\Models\SocialNotification;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Str;

/**
 * Queued broadcast: high-volume social activity notifications are dispatched
 * asynchronously via the queue worker.
 */
class SocialNotificationCreated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $notificationId;

    public int $userId;

    public string $type;

    public string $actionText;

    public ?int $postId;

    public ?int $commentId;

    public ?string $preview;

    public int $unreadCount;

    /** @var array<string, mixed> */
    public array $actor;

    public ?string $createdAt;

    public function __construct(SocialNotification $notification)
    {
        $notification->loadMissing([
            'actor:id,email,role',
            'actor.socialProfile:id,user_id,username,display_name,avatar_url,is_verified',
            'actor.touristProfile:id,user_id,name',
            'post:id,content',
        ]);

        $actorProfile = $notification->actor?->socialProfile;
        $actorName = $actorProfile?->display_name ?? $notification->actor?->display_name ?? 'Người dùng';
        $actorUsername = $actorProfile?->username ?? explode('@', $notification->actor?->email ?? 'traveler')[0];

        $this->notificationId = (int) $notification->id;
        $this->userId = (int) $notification->user_id;
        $this->type = (string) $notification->type;
        $this->actionText = match ($notification->type) {
            'like_post' => 'đã thích bài viết của bạn',
            'comment_post' => 'đã bình luận bài viết của bạn',
            'reply_comment' => 'đã trả lời bình luận của bạn',
            'follow_user' => 'đã bắt đầu theo dõi bạn',
            default => 'đã tương tác với bạn',
        };
        $this->postId = $notification->post_id ? (int) $notification->post_id : null;
        $this->commentId = $notification->comment_id ? (int) $notification->comment_id : null;
        $this->preview = $notification->data['preview'] ?? ($notification->post ? Str::limit((string) $notification->post->content, 80) : null);
        $this->unreadCount = SocialNotification::query()
            ->where('user_id', $this->userId)
            ->where('is_read', false)
            ->count();
        $this->actor = [
            'id' => $notification->actor?->id,
            'username' => $actorUsername,
            'display_name' => $actorName,
            'avatar_url' => $actorProfile?->avatar_url,
            'is_verified' => (bool) ($actorProfile?->is_verified ?? false),
        ];
        $this->createdAt = $notification->created_at?->toIso8601String();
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
        return 'social.notification.created';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->notificationId,
            'user_id' => $this->userId,
            'type' => $this->type,
            'action_text' => $this->actionText,
            'is_read' => false,
            'post_id' => $this->postId,
            'comment_id' => $this->commentId,
            'preview' => $this->preview,
            'unread_count' => $this->unreadCount,
            'actor' => $this->actor,
            'created_at' => $this->createdAt,
        ];
    }
}

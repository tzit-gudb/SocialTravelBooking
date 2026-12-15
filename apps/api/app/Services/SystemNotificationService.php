<?php

namespace App\Services;

use App\Events\SystemNotificationCreated;
use App\Models\SystemNotification;
use App\Models\User;
use Illuminate\Support\Facades\Log;

class SystemNotificationService
{
    /**
     * Tạo thông báo hệ thống cho người dùng và phát realtime qua Reverb (private-user.{id}).
     *
     * @param  array<string, mixed>  $data
     */
    public function notify(
        int $userId,
        string $category,
        string $type,
        string $title,
        string $body,
        array $data = []
    ): ?SystemNotification {
        if ($userId <= 0) {
            return null;
        }

        try {
            $notification = SystemNotification::create([
                'user_id' => $userId,
                'category' => $category,
                'type' => $type,
                'title' => $title,
                'body' => $body,
                'data' => $data,
                'is_read' => false,
            ]);

            $unreadCount = $this->unreadCount($userId);

            try {
                SystemNotificationCreated::dispatch($notification, $unreadCount);
            } catch (\Throwable $e) {
                Log::warning('Không thể phát SystemNotificationCreated: '.$e->getMessage());
            }

            return $notification;
        } catch (\Throwable $e) {
            Log::warning('Không thể tạo SystemNotification: '.$e->getMessage(), [
                'user_id' => $userId,
                'type' => $type,
            ]);

            return null;
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function listForUser(User $user, string $category = 'all', int $perPage = 25): array
    {
        $perPage = min(max($perPage, 1), 50);

        $query = SystemNotification::query()
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if (in_array($category, ['booking', 'coupon', 'moderation', 'system'], true)) {
            $query->where('category', $category);
        }

        $paginator = $query->paginate($perPage);

        return [
            'data' => collect($paginator->items())->map(fn (SystemNotification $n) => $this->format($n))->values()->all(),
            'unread_count' => $this->unreadCount($user->id),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    public function unreadCount(int $userId): int
    {
        return SystemNotification::query()
            ->where('user_id', $userId)
            ->where('is_read', false)
            ->count();
    }

    public function markRead(User $user, int $notificationId): ?array
    {
        $notification = SystemNotification::query()
            ->where('id', $notificationId)
            ->where('user_id', $user->id)
            ->first();

        if (! $notification) {
            return null;
        }

        if (! $notification->is_read) {
            $notification->update([
                'is_read' => true,
                'read_at' => now(),
            ]);
        }

        return [
            'notification' => $this->format($notification->fresh()),
            'unread_count' => $this->unreadCount($user->id),
        ];
    }

    public function markAllRead(User $user): array
    {
        $updated = SystemNotification::query()
            ->where('user_id', $user->id)
            ->where('is_read', false)
            ->update([
                'is_read' => true,
                'read_at' => now(),
            ]);

        return [
            'marked_read' => $updated,
            'unread_count' => 0,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function format(SystemNotification $n): array
    {
        return [
            'id' => $n->id,
            'category' => $n->category,
            'type' => $n->type,
            'title' => $n->title,
            'body' => $n->body,
            'data' => $n->data ?? [],
            'is_read' => (bool) $n->is_read,
            'read_at' => $n->read_at?->toIso8601String(),
            'created_at' => $n->created_at?->toIso8601String(),
        ];
    }
}

<?php

namespace App\Services;

use App\Events\ChatMessageSent;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class ChatService
{
    /**
     * Mở hoặc lấy lại cuộc hội thoại giữa Du khách và Nhà cung cấp.
     *
     * @return array<string, mixed>
     */
    public function openOrGetConversation(User $tourist, int $providerId, ?int $serviceId = null): array
    {
        $provider = ProviderProfile::query()->find($providerId);
        if (! $provider) {
            throw new NotFoundHttpException('Không tìm thấy thông tin Nhà cung cấp.');
        }

        if ($serviceId !== null) {
            $belongs = Service::query()
                ->where('id', $serviceId)
                ->where('provider_id', $provider->id)
                ->exists();
            if (! $belongs) {
                $serviceId = null;
            }
        }

        $conversation = Conversation::query()->firstOrCreate(
            [
                'tourist_id' => $tourist->id,
                'provider_id' => $provider->id,
            ],
            [
                'service_id' => $serviceId,
                'tourist_unread_count' => 0,
                'provider_unread_count' => 0,
            ]
        );

        if ($serviceId !== null && (int) $conversation->service_id !== $serviceId) {
            $conversation->update(['service_id' => $serviceId]);
        }

        $conversation->load($this->conversationRelations());

        return $this->formatConversation($conversation, 'tourist');
    }

    /**
     * Danh sách cuộc hội thoại của Du khách.
     *
     * @return array<string, mixed>
     */
    public function listForTourist(User $tourist): array
    {
        $items = Conversation::query()
            ->where('tourist_id', $tourist->id)
            ->with($this->conversationRelations())
            ->orderByRaw('COALESCE(last_message_at, updated_at) DESC')
            ->orderByDesc('id')
            ->get();

        $totalUnread = (int) $items->sum('tourist_unread_count');

        return [
            'data' => $items->map(fn (Conversation $c) => $this->formatConversation($c, 'tourist'))->values()->all(),
            'unread_total' => $totalUnread,
        ];
    }

    /**
     * Danh sách cuộc hội thoại của Nhà cung cấp.
     *
     * @return array<string, mixed>
     */
    public function listForProvider(ProviderProfile $provider, string $search = ''): array
    {
        $query = Conversation::query()
            ->where('provider_id', $provider->id)
            ->with($this->conversationRelations())
            ->orderByRaw('COALESCE(last_message_at, updated_at) DESC')
            ->orderByDesc('id');

        $search = trim($search);
        if ($search !== '') {
            $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $search).'%';
            $query->where(function ($sub) use ($like) {
                $sub->where('last_message_preview', 'ilike', $like)
                    ->orWhereHas('tourist', function ($u) use ($like) {
                        $u->where('email', 'ilike', $like)
                            ->orWhereHas('touristProfile', fn ($tp) => $tp->where('name', 'ilike', $like))
                            ->orWhereHas('socialProfile', fn ($sp) => $sp->where('display_name', 'ilike', $like));
                    });
            });
        }

        $items = $query->get();
        $totalUnread = (int) Conversation::query()
            ->where('provider_id', $provider->id)
            ->sum('provider_unread_count');

        return [
            'data' => $items->map(fn (Conversation $c) => $this->formatConversation($c, 'provider'))->values()->all(),
            'unread_total' => $totalUnread,
        ];
    }

    /**
     * Lấy lịch sử tin nhắn của cuộc hội thoại & tự đánh dấu đã đọc phía người xem.
     *
     * @return array<string, mixed>
     */
    public function listMessages(Conversation $conversation, string $viewerRole, int $limit = 60): array
    {
        $limit = min(max($limit, 10), 150);

        DB::transaction(function () use ($conversation, $viewerRole) {
            $counterpartRole = $viewerRole === 'tourist' ? 'provider' : 'tourist';

            Message::query()
                ->where('conversation_id', $conversation->id)
                ->where('sender_role', $counterpartRole)
                ->where('is_read', false)
                ->update([
                    'is_read' => true,
                    'read_at' => now(),
                ]);

            if ($viewerRole === 'tourist' && $conversation->tourist_unread_count > 0) {
                $conversation->update(['tourist_unread_count' => 0]);
            } elseif ($viewerRole === 'provider' && $conversation->provider_unread_count > 0) {
                $conversation->update(['provider_unread_count' => 0]);
                AppCacheService::invalidate(AppCacheService::NS_PROVIDER_BADGES);
            }
        });

        $conversation->refresh()->load($this->conversationRelations());

        $messages = Message::query()
            ->where('conversation_id', $conversation->id)
            ->with([
                'sender:id,email,role',
                'sender.touristProfile:id,user_id,name',
                'sender.socialProfile:id,user_id,display_name,avatar_url',
                'sender.providerProfile:id,user_id,business_name,avatar_url',
                'service:id,name,type,base_price,price_unit',
                'service.media',
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values();

        return [
            'conversation' => $this->formatConversation($conversation, $viewerRole),
            'messages' => $messages->map(fn (Message $m) => $this->formatMessage($m))->values()->all(),
        ];
    }

    /**
     * Gửi tin nhắn trong cuộc hội thoại (cập nhật preview, unread count & phát Reverb 2 chiều).
     *
     * @return array<string, mixed>
     */
    public function sendMessage(
        Conversation $conversation,
        User $sender,
        string $senderRole,
        string $content,
        ?int $serviceId = null
    ): array {
        $cleanContent = trim($content);
        if ($cleanContent === '') {
            throw new HttpException(422, 'Nội dung tin nhắn không được để trống.');
        }

        if ($serviceId !== null) {
            $belongs = Service::query()
                ->where('id', $serviceId)
                ->where('provider_id', $conversation->provider_id)
                ->exists();
            if (! $belongs) {
                $serviceId = null;
            }
        }

        $message = DB::transaction(function () use ($conversation, $sender, $senderRole, $cleanContent, $serviceId) {
            $message = Message::create([
                'conversation_id' => $conversation->id,
                'sender_id' => $sender->id,
                'sender_role' => $senderRole,
                'service_id' => $serviceId,
                'content' => $cleanContent,
                'is_read' => false,
            ]);

            $updates = [
                'last_message_preview' => Str::limit($cleanContent, 160),
                'last_message_at' => $message->created_at ?? now(),
            ];

            if ($serviceId !== null) {
                $updates['service_id'] = $serviceId;
            }

            if ($senderRole === 'tourist') {
                $updates['provider_unread_count'] = (int) $conversation->provider_unread_count + 1;
            } else {
                $updates['tourist_unread_count'] = (int) $conversation->tourist_unread_count + 1;
            }

            $conversation->update($updates);

            return $message;
        });

        AppCacheService::invalidate(AppCacheService::NS_PROVIDER_BADGES);

        $conversation->refresh()->load($this->conversationRelations());
        $message->load([
            'sender:id,email,role',
            'sender.touristProfile:id,user_id,name',
            'sender.socialProfile:id,user_id,display_name,avatar_url',
            'sender.providerProfile:id,user_id,business_name,avatar_url',
            'service:id,name,type,base_price,price_unit',
            'service.media',
        ]);

        $formattedMessage = $this->formatMessage($message);
        $formattedConversation = $this->formatConversation($conversation, $senderRole);

        $touristTotalUnread = (int) Conversation::query()
            ->where('tourist_id', $conversation->tourist_id)
            ->sum('tourist_unread_count');
        $providerTotalUnread = (int) Conversation::query()
            ->where('provider_id', $conversation->provider_id)
            ->sum('provider_unread_count');

        try {
            ChatMessageSent::dispatch(
                (int) $conversation->tourist_id,
                (int) $conversation->provider_id,
                (int) $conversation->id,
                $formattedMessage,
                $this->formatConversation($conversation, $senderRole === 'tourist' ? 'provider' : 'tourist'),
                $touristTotalUnread,
                $providerTotalUnread
            );
        } catch (\Throwable $e) {
            Log::warning('Không thể phát ChatMessageSent: '.$e->getMessage());
        }

        return [
            'message' => $formattedMessage,
            'conversation' => $formattedConversation,
            'tourist_unread_total' => $touristTotalUnread,
            'provider_unread_total' => $providerTotalUnread,
        ];
    }

    public function getTouristUnreadTotal(User $tourist): int
    {
        return (int) Conversation::query()
            ->where('tourist_id', $tourist->id)
            ->sum('tourist_unread_count');
    }

    public function requireConversationForTourist(User $tourist, int $conversationId): Conversation
    {
        $conversation = Conversation::query()->find($conversationId);
        if (! $conversation) {
            throw new NotFoundHttpException('Không tìm thấy cuộc trò chuyện.');
        }

        if ((int) $conversation->tourist_id !== (int) $tourist->id) {
            throw new HttpException(403, 'Bạn không có quyền truy cập cuộc trò chuyện này.');
        }

        return $conversation;
    }

    public function requireConversationForProvider(ProviderProfile $provider, int $conversationId): Conversation
    {
        $conversation = Conversation::query()->find($conversationId);
        if (! $conversation) {
            throw new NotFoundHttpException('Không tìm thấy cuộc trò chuyện.');
        }

        if ((int) $conversation->provider_id !== (int) $provider->id) {
            throw new HttpException(403, 'Bạn không có quyền truy cập cuộc trò chuyện này.');
        }

        return $conversation;
    }

    /**
     * @return array<int, string>
     */
    private function conversationRelations(): array
    {
        return [
            'tourist:id,email,role',
            'tourist.touristProfile:id,user_id,name,phone_number',
            'tourist.socialProfile:id,user_id,username,display_name,avatar_url,is_verified',
            'provider:id,user_id,business_name,avatar_url,phone,address,status',
            'service:id,name,type,base_price,price_unit',
            'service.media',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatConversation(Conversation $c, string $viewerRole): array
    {
        $touristUser = $c->tourist;
        $touristName = $touristUser?->socialProfile?->display_name
            ?? $touristUser?->touristProfile?->name
            ?? $touristUser?->display_name
            ?? 'Du khách';
        $touristAvatar = $touristUser?->socialProfile?->avatar_url;

        $serviceCover = $c->service?->media?->firstWhere('is_cover', true)?->url
            ?? $c->service?->media?->first()?->url;

        return [
            'id' => $c->id,
            'tourist_id' => (int) $c->tourist_id,
            'provider_id' => (int) $c->provider_id,
            'service_id' => $c->service_id ? (int) $c->service_id : null,
            'last_message_preview' => $c->last_message_preview,
            'last_message_at' => $c->last_message_at?->toIso8601String(),
            'unread_count' => $viewerRole === 'tourist'
                ? (int) $c->tourist_unread_count
                : (int) $c->provider_unread_count,
            'tourist_unread_count' => (int) $c->tourist_unread_count,
            'provider_unread_count' => (int) $c->provider_unread_count,
            'tourist' => [
                'id' => $touristUser?->id,
                'name' => $touristName,
                'email' => $touristUser?->email,
                'phone' => $touristUser?->touristProfile?->phone_number,
                'avatar_url' => $touristAvatar,
            ],
            'provider' => [
                'id' => $c->provider?->id,
                'business_name' => $c->provider?->business_name ?? 'Nhà cung cấp',
                'avatar_url' => $c->provider?->avatar_url,
                'phone' => $c->provider?->phone,
                'address' => $c->provider?->address,
                'is_verified' => ($c->provider?->status ?? null) === 'approved',
            ],
            'service' => $c->service ? [
                'id' => $c->service->id,
                'name' => $c->service->name,
                'type' => $c->service->type,
                'base_price' => (float) $c->service->base_price,
                'price_unit' => $c->service->price_unit,
                'cover_url' => $serviceCover,
            ] : null,
            'created_at' => $c->created_at?->toIso8601String(),
            'updated_at' => $c->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatMessage(Message $m): array
    {
        $senderName = $m->sender_role === 'provider'
            ? ($m->sender?->providerProfile?->business_name ?? 'Nhà cung cấp')
            : ($m->sender?->socialProfile?->display_name
                ?? $m->sender?->touristProfile?->name
                ?? $m->sender?->display_name
                ?? 'Du khách');

        $senderAvatar = $m->sender_role === 'provider'
            ? $m->sender?->providerProfile?->avatar_url
            : $m->sender?->socialProfile?->avatar_url;

        $serviceCover = $m->service?->media?->firstWhere('is_cover', true)?->url
            ?? $m->service?->media?->first()?->url;

        return [
            'id' => $m->id,
            'conversation_id' => (int) $m->conversation_id,
            'sender_id' => (int) $m->sender_id,
            'sender_role' => $m->sender_role,
            'sender_name' => $senderName,
            'sender_avatar' => $senderAvatar,
            'content' => $m->content,
            'is_read' => (bool) $m->is_read,
            'read_at' => $m->read_at?->toIso8601String(),
            'service' => $m->service ? [
                'id' => $m->service->id,
                'name' => $m->service->name,
                'type' => $m->service->type,
                'base_price' => (float) $m->service->base_price,
                'price_unit' => $m->service->price_unit,
                'cover_url' => $serviceCover,
            ] : null,
            'created_at' => $m->created_at?->toIso8601String(),
        ];
    }
}

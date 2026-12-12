<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicPostController extends Controller
{
    /**
     * GET /api/v1/public/posts/featured
     * Lấy tối đa 6 bài viết cộng đồng mới nhất (công khai & không bị ẩn) cho Trang chủ & Tab Khám phá.
     */
    public function featured(Request $request): JsonResponse
    {
        $limit = min(max((int) $request->query('limit', 6), 1), 30);

        $posts = Post::query()
            ->where('visibility', 'public')
            ->where('is_hidden', false)
            ->with([
                'user:id,email,role',
                'user.socialProfile:id,user_id,username,display_name,avatar_url,is_verified',
                'user.touristProfile:id,user_id,name',
                'user.providerProfile:id,user_id,business_name',
                'media',
                'tags:id,name,display_name',
                'service:id,name,type,base_price,price_unit',
            ])
            ->latest('created_at')
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(function (Post $post) {
                $firstMedia = $post->media->first();
                $socialProfile = $post->user?->socialProfile;
                $username = $socialProfile?->username
                    ?? explode('@', $post->user?->email ?? 'traveler')[0];
                $displayName = $socialProfile?->display_name
                    ?? $post->user?->display_name
                    ?? 'Du khách';
                $avatarUrl = $socialProfile?->avatar_url ?? $post->user?->avatar_url;

                return [
                    'id' => $post->id,
                    'content' => $post->content,
                    'location_name' => $post->location_name,
                    'likes_count' => (int) $post->likes_count,
                    'comments_count' => (int) $post->comments_count,
                    'shares_count' => (int) $post->shares_count,
                    'created_at' => $post->created_at?->toIso8601String(),
                    'has_media' => $post->media->isNotEmpty(),
                    'media_count' => $post->media->count(),
                    'cover_media' => $firstMedia ? [
                        'id' => $firstMedia->id,
                        'url' => $firstMedia->url,
                        'media_type' => $firstMedia->media_type ?? 'image',
                        'type' => $firstMedia->media_type ?? 'image',
                        'thumbnail_url' => $firstMedia->thumbnail_url,
                        'width' => $firstMedia->width,
                        'height' => $firstMedia->height,
                    ] : null,
                    'media' => $post->media->map(fn ($m) => [
                        'id' => $m->id,
                        'url' => $m->url,
                        'media_type' => $m->media_type ?? 'image',
                        'type' => $m->media_type ?? 'image',
                        'thumbnail_url' => $m->thumbnail_url,
                        'width' => $m->width,
                        'height' => $m->height,
                    ])->values(),
                    'tags' => $post->tags->map(fn ($tag) => [
                        'id' => $tag->id,
                        'name' => $tag->name,
                        'display_name' => $tag->display_name,
                    ])->values(),
                    'author' => [
                        'id' => $post->user?->id,
                        'name' => $displayName,
                        'display_name' => $displayName,
                        'username' => $username,
                        'avatar_url' => $avatarUrl,
                        'is_verified' => (bool) ($socialProfile?->is_verified ?? false),
                    ],
                    'service' => $post->service ? [
                        'id' => $post->service->id,
                        'name' => $post->service->name,
                        'type' => $post->service->type,
                        'base_price' => (float) $post->service->base_price,
                        'price_unit' => $post->service->price_unit,
                    ] : null,
                ];
            })
            ->values();

        return response()->json([
            'success' => true,
            'data' => $posts,
        ]);
    }
}

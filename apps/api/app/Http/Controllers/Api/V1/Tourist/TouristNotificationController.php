<?php

namespace App\Http\Controllers\Api\V1\Tourist;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\SystemNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TouristNotificationController extends Controller
{
    public function __construct(
        private readonly SystemNotificationService $notificationService
    ) {}

    /**
     * GET /api/v1/tourist/notifications
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $category = (string) $request->query('category', 'all');
        $perPage = (int) $request->query('per_page', 25);

        $result = $this->notificationService->listForUser($user, $category, $perPage);

        return response()->json([
            'success' => true,
            'data' => $result['data'],
            'unread_count' => $result['unread_count'],
            'meta' => $result['meta'],
        ]);
    }

    /**
     * GET /api/v1/tourist/notifications/unread-count
     */
    public function unreadCount(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json([
            'success' => true,
            'data' => [
                'unread_count' => $this->notificationService->unreadCount($user->id),
            ],
        ]);
    }

    /**
     * POST /api/v1/tourist/notifications/{id}/read
     */
    public function markRead(Request $request, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $result = $this->notificationService->markRead($user, $id);

        if (! $result) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy thông báo.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $result,
        ]);
    }

    /**
     * POST /api/v1/tourist/notifications/read-all
     */
    public function markAllRead(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $result = $this->notificationService->markAllRead($user);

        return response()->json([
            'success' => true,
            'message' => 'Đã đánh dấu đọc tất cả thông báo.',
            'data' => $result,
        ]);
    }
}

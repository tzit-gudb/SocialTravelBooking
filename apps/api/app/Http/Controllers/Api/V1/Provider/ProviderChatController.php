<?php

namespace App\Http\Controllers\Api\V1\Provider;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\ChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProviderChatController extends Controller
{
    public function __construct(
        private readonly ChatService $chatService
    ) {}

    /**
     * GET /api/v1/provider/conversations
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $provider = $user->providerProfile;
        if (! $provider) {
            return response()->json([
                'success' => true,
                'data' => [],
                'unread_total' => 0,
            ]);
        }

        $result = $this->chatService->listForProvider(
            $provider,
            (string) $request->query('q', '')
        );

        return response()->json([
            'success' => true,
            'data' => $result['data'],
            'unread_total' => $result['unread_total'],
        ]);
    }

    /**
     * GET /api/v1/provider/conversations/{id}/messages
     */
    public function messages(Request $request, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $provider = $user->providerProfile;
        if (! $provider) {
            return response()->json(['success' => false, 'message' => 'Hồ sơ nhà cung cấp chưa sẵn sàng.'], 403);
        }

        $conversation = $this->chatService->requireConversationForProvider($provider, $id);
        $result = $this->chatService->listMessages(
            $conversation,
            'provider',
            (int) $request->query('limit', 60)
        );

        return response()->json([
            'success' => true,
            'data' => $result,
        ]);
    }

    /**
     * POST /api/v1/provider/conversations/{id}/messages
     */
    public function send(Request $request, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $provider = $user->providerProfile;
        if (! $provider) {
            return response()->json(['success' => false, 'message' => 'Hồ sơ nhà cung cấp chưa sẵn sàng.'], 403);
        }

        $validated = $request->validate([
            'content' => ['required', 'string', 'max:2000'],
        ], [
            'content.required' => 'Vui lòng nhập nội dung tin nhắn.',
            'content.max' => 'Tin nhắn không được vượt quá 2000 ký tự.',
        ]);

        $conversation = $this->chatService->requireConversationForProvider($provider, $id);
        $result = $this->chatService->sendMessage(
            $conversation,
            $user,
            'provider',
            (string) $validated['content']
        );

        return response()->json([
            'success' => true,
            'data' => $result,
        ], 201);
    }
}

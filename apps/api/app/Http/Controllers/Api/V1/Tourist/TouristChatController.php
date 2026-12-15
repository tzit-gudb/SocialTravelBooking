<?php

namespace App\Http\Controllers\Api\V1\Tourist;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\ChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TouristChatController extends Controller
{
    public function __construct(
        private readonly ChatService $chatService
    ) {}

    /**
     * GET /api/v1/tourist/conversations
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $result = $this->chatService->listForTourist($user);

        return response()->json([
            'success' => true,
            'data' => $result['data'],
            'unread_total' => $result['unread_total'],
        ]);
    }

    /**
     * POST /api/v1/tourist/conversations
     */
    public function open(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $validated = $request->validate([
            'provider_id' => ['required', 'integer', 'exists:provider_profiles,id'],
            'service_id' => ['nullable', 'integer', 'exists:services,id'],
        ]);

        $conversation = $this->chatService->openOrGetConversation(
            $user,
            (int) $validated['provider_id'],
            isset($validated['service_id']) ? (int) $validated['service_id'] : null
        );

        return response()->json([
            'success' => true,
            'data' => $conversation,
        ], 201);
    }

    /**
     * GET /api/v1/tourist/conversations/{id}/messages
     */
    public function messages(Request $request, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $conversation = $this->chatService->requireConversationForTourist($user, $id);
        $result = $this->chatService->listMessages(
            $conversation,
            'tourist',
            (int) $request->query('limit', 60)
        );

        return response()->json([
            'success' => true,
            'data' => $result,
        ]);
    }

    /**
     * POST /api/v1/tourist/conversations/{id}/messages
     */
    public function send(Request $request, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $validated = $request->validate([
            'content' => ['required', 'string', 'max:2000'],
            'service_id' => ['nullable', 'integer', 'exists:services,id'],
        ], [
            'content.required' => 'Vui lòng nhập nội dung tin nhắn.',
            'content.max' => 'Tin nhắn không được vượt quá 2000 ký tự.',
        ]);

        $conversation = $this->chatService->requireConversationForTourist($user, $id);
        $result = $this->chatService->sendMessage(
            $conversation,
            $user,
            'tourist',
            (string) $validated['content'],
            isset($validated['service_id']) ? (int) $validated['service_id'] : null
        );

        return response()->json([
            'success' => true,
            'data' => $result,
        ], 201);
    }
}

<?php

namespace App\Http\Controllers\Api\V1\Tourist;

use App\Http\Controllers\Controller;
use App\Services\AiTripPlannerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class AiTripPlannerController extends Controller
{
    public function __construct(
        private readonly AiTripPlannerService $tripPlannerService
    ) {}

    /**
     * POST /api/v1/tourist/ai/trip-planner
     */
    public function chat(Request $request): JsonResponse
    {
        // Multi-round Gemini function calling can exceed PHP's default 30s max_execution_time
        if (function_exists('set_time_limit')) {
            @set_time_limit(180);
        }

        $validated = $request->validate([
            'message' => ['required', 'string', 'min:3', 'max:1000'],
            'session_id' => ['nullable', 'integer', 'min:1'],
            'request_id' => ['nullable', 'string', 'max:80'],
        ]);

        try {
            $result = $this->tripPlannerService->chat(
                $request->user(),
                $validated['message'],
                isset($validated['session_id']) ? (int) $validated['session_id'] : null,
                $validated['request_id'] ?? null
            );

            return response()->json([
                'success' => true,
                'data' => $result,
            ]);
        } catch (RuntimeException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 503);
        }
    }

    /**
     * GET /api/v1/tourist/ai/sessions
     */
    public function sessions(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->tripPlannerService->listSessions($request->user()),
        ]);
    }

    /**
     * GET /api/v1/tourist/ai/sessions/{id}
     */
    public function showSession(Request $request, int $id): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->tripPlannerService->getSessionDetail($request->user(), $id),
        ]);
    }

    /**
     * DELETE /api/v1/tourist/ai/sessions/{id}
     */
    public function destroySession(Request $request, int $id): JsonResponse
    {
        $this->tripPlannerService->deleteSession($request->user(), $id);

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa phiên lập kế hoạch AI.',
        ]);
    }
}

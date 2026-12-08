<?php

namespace App\Http\Controllers\Api\V1\Provider;

use App\Http\Controllers\Controller;
use App\Services\AiTourItineraryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class AiTourController extends Controller
{
    public function __construct(
        private readonly AiTourItineraryService $itineraryService
    ) {}

    /**
     * POST /api/v1/provider/ai/generate-itinerary
     */
    public function generateItinerary(Request $request): JsonResponse
    {
        // AI generation can exceed PHP's default 30s max_execution_time
        if (function_exists('set_time_limit')) {
            @set_time_limit(180);
        }

        $validated = $request->validate([
            'days' => ['required', 'integer', 'min:1', 'max:14'],
            'tour_name' => ['nullable', 'string', 'max:255'],
            'location_name' => ['required', 'string', 'min:2', 'max:150'],
            'departure_point' => ['nullable', 'string', 'max:150'],
            'desired_stops' => ['nullable', 'string', 'max:600'],
            'target_audience' => ['nullable', 'string', 'max:150'],
            'pace' => ['nullable', 'in:relaxed,balanced,packed'],
            'notes' => ['nullable', 'string', 'max:600'],
            'force_refresh' => ['nullable', 'boolean'],
            'request_id' => ['nullable', 'string', 'max:80'],
        ]);

        try {
            $result = $this->itineraryService->generate(
                $validated,
                $request->user()?->id ? (int) $request->user()->id : null,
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
}

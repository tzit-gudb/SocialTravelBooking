<?php

namespace App\Http\Controllers\Api\V1\TripPlanner;

use App\Http\Controllers\Controller;
use App\Services\HybridRoutingService;
use App\Services\TripExpenseService;
use App\Services\TripPlannerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TripPlannerController extends Controller
{
    public function __construct(
        private readonly TripPlannerService $tripService,
        private readonly HybridRoutingService $routingService,
        private readonly TripExpenseService $expenseService,
    ) {}

    public function meta(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Lấy cấu hình lịch trình du lịch thành công.',
            'data' => $this->tripService->getMeta(),
        ]);
    }

    public function searchPois(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'province_slug' => ['nullable', 'string', 'max:80'],
            'sub_location_slug' => ['nullable', 'string', 'max:80'],
            'poi_category' => ['nullable', 'string', 'max:40'],
            'smart_group' => ['nullable', 'string', 'in:destination,food,cafe,nightlife,other,stay'],
            'source' => ['nullable', 'string', 'in:osm,stb_service,custom'],
            'bbox' => ['nullable', 'string', 'max:100'],
            'min_lat' => ['nullable', 'numeric', 'between:-90,90'],
            'min_lng' => ['nullable', 'numeric', 'between:-180,180'],
            'max_lat' => ['nullable', 'numeric', 'between:-90,90'],
            'max_lng' => ['nullable', 'numeric', 'between:-180,180'],
            'near_lat' => ['nullable', 'numeric', 'between:7,24.5'],
            'near_lng' => ['nullable', 'numeric', 'between:101.5,111'],
            'radius_m' => ['nullable', 'integer', 'min:50', 'max:5000'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:60'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $result = $this->tripService->searchPois($validated);

        return response()->json([
            'success' => true,
            'message' => 'Tìm kiếm địa điểm thành công.',
            'data' => $result['items'],
            'meta' => $result['meta'],
        ]);
    }

    public function mapPins(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'province_slug' => ['nullable', 'string', 'max:80'],
            'sub_location_slug' => ['nullable', 'string', 'max:80'],
            'poi_category' => ['nullable', 'string', 'max:40'],
            'smart_group' => ['nullable', 'string', 'in:destination,food,cafe,nightlife,other,stay'],
            'bbox' => ['nullable', 'string', 'max:100'],
            'min_lat' => ['nullable', 'numeric', 'between:-90,90'],
            'min_lng' => ['nullable', 'numeric', 'between:-180,180'],
            'max_lat' => ['nullable', 'numeric', 'between:-90,90'],
            'max_lng' => ['nullable', 'numeric', 'between:-180,180'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:2000'],
        ]);

        $result = $this->tripService->getMapPins($validated);

        return response()->json([
            'success' => true,
            'message' => 'Lấy điểm bản đồ thành công.',
            'data' => $result['items'],
            'meta' => $result['meta'],
        ]);
    }

    public function discover(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'province_slug' => ['nullable', 'string', 'max:80'],
            'q' => ['nullable', 'string', 'max:120'],
            'sort' => ['nullable', 'string', 'in:popular,newest'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:30'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $result = $this->tripService->discoverPublicItineraries($validated);

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách lịch trình cộng đồng thành công.',
            'data' => $result['items'],
            'meta' => $result['meta'],
        ]);
    }

    public function routeMetrics(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'points' => ['required', 'array', 'min:2', 'max:25'],
            'points.*.lat' => ['required', 'numeric', 'between:7,24.5'],
            'points.*.lng' => ['required', 'numeric', 'between:101.5,111'],
        ]);

        $route = $this->routingService->routeSequence($validated['points']);

        return response()->json([
            'success' => true,
            'message' => 'Tính toán tuyến đường thành công.',
            'data' => $route,
        ]);
    }

    public function parsePrompt(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'text' => ['required', 'string', 'min:2', 'max:1000'],
        ]);

        $parsed = $this->tripService->parsePrompt($validated['text']);

        return response()->json([
            'success' => true,
            'message' => 'Phân tích yêu cầu du lịch thành công.',
            'data' => $parsed,
        ]);
    }

    public function aiGenerate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'mode' => ['nullable', 'string', 'in:form,prompt,auto'],
            'prompt' => ['nullable', 'string', 'max:1000'],
            'title' => ['nullable', 'string', 'max:200'],
            'province_slug' => ['nullable', 'string', 'max:80'],
            'hub_slug' => ['nullable', 'string', 'max:80'],
            'legs' => ['nullable', 'array', 'max:4'],
            'legs.*.province_slug' => ['required_with:legs', 'string', 'max:80'],
            'legs.*.hub_slug' => ['nullable', 'string', 'max:80'],
            'legs.*.days_count' => ['required_with:legs', 'integer', 'min:1', 'max:7'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'days_count' => ['nullable', 'integer', 'min:1', 'max:14'],
            'travelers_count' => ['nullable', 'integer', 'min:1', 'max:20'],
            'budget_vnd' => ['nullable', 'integer', 'min:300000', 'max:500000000'],
            'max_pois_per_day' => ['nullable', 'integer', 'min:2', 'max:6'],
            'group_type' => ['nullable', 'string', 'in:solo,couple,friends,family,company,unknown'],
            'pace' => ['nullable', 'string', 'in:relaxed,moderate,packed'],
            'vibe_tags' => ['nullable', 'array'],
            'vibe_tags.*' => ['string', 'max:40'],
            'avoid_tags' => ['nullable', 'array'],
            'avoid_tags.*' => ['string', 'max:40'],
            'budget_flex_pct' => ['nullable', 'numeric', 'min:0', 'max:0.25'],
            'save' => ['nullable', 'boolean'],
        ]);

        if (empty($validated['prompt']) && empty($validated['province_slug']) && empty($validated['legs'])) {
            return response()->json([
                'success' => false,
                'message' => 'Vui lòng nhập yêu cầu chuyến đi hoặc chọn tỉnh/thành phố điểm đến.',
                'errors' => ['prompt' => ['Cần nhập mô tả chuyến đi hoặc chọn điểm đến.']],
            ], 422);
        }

        $result = $this->tripService->generateWithAi($request->user(), $validated);

        return response()->json([
            'success' => true,
            'message' => 'Đã khởi tạo lịch trình tối ưu thành công.',
            'data' => $result,
        ], ($result['saved'] ?? false) ? 201 : 200);
    }

    public function suggestAlternatives(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'province_slug' => ['required', 'string', 'max:80'],
            'hub_slug' => ['nullable', 'string', 'max:80'],
            'poi_category' => ['required', 'string', 'max:40'],
            'time_slot' => ['nullable', 'string', 'max:30'],
            'current_lat' => ['required', 'numeric', 'between:7,24.5'],
            'current_lng' => ['required', 'numeric', 'between:101.5,111'],
            'prev_lat' => ['nullable', 'numeric', 'between:7,24.5'],
            'prev_lng' => ['nullable', 'numeric', 'between:101.5,111'],
            'next_lat' => ['nullable', 'numeric', 'between:7,24.5'],
            'next_lng' => ['nullable', 'numeric', 'between:101.5,111'],
            'current_cost_vnd' => ['nullable', 'integer', 'min:0'],
            'exclude_external_ids' => ['nullable', 'array'],
            'exclude_external_ids.*' => ['string', 'max:120'],
            'exclude_names' => ['nullable', 'array'],
            'exclude_names.*' => ['string', 'max:255'],
            'vibe_tags' => ['nullable', 'array'],
            'vibe_tags.*' => ['string', 'max:40'],
            'avoid_tags' => ['nullable', 'array'],
            'avoid_tags.*' => ['string', 'max:40'],
            'group_type' => ['nullable', 'string', 'max:30'],
            'budget_per_stop_vnd' => ['nullable', 'numeric', 'min:50000'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:10'],
        ]);

        $res = $this->tripService->suggestAlternatives($validated);

        return response()->json([
            'success' => true,
            'message' => 'Gợi ý điểm thay thế gần tuyến đường thành công.',
            'data' => $res,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách lịch trình thành công.',
            'data' => $this->tripService->listUserItineraries($request->user()),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate($this->itineraryValidationRules(isCreate: true));
        $itinerary = $this->tripService->createItinerary($request->user(), $validated);

        return response()->json([
            'success' => true,
            'message' => 'Tạo lịch trình thành công.',
            'data' => $this->tripService->formatItinerary($itinerary),
        ], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $itinerary = $this->tripService->getItinerary($id, $request->user(), true);

        return response()->json([
            'success' => true,
            'message' => 'Lấy chi tiết lịch trình thành công.',
            'data' => $this->tripService->formatItinerary($itinerary),
        ]);
    }

    public function showPublic(Request $request, int $id): JsonResponse
    {
        $itinerary = $this->tripService->getItinerary($id, $request->user(), false);

        return response()->json([
            'success' => true,
            'message' => 'Lấy chi tiết lịch trình công khai thành công.',
            'data' => $this->tripService->formatItinerary($itinerary),
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate($this->itineraryValidationRules(isCreate: false));
        $itinerary = $this->tripService->updateItinerary($request->user(), $id, $validated);

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật lịch trình thành công.',
            'data' => $this->tripService->formatItinerary($itinerary),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->tripService->deleteItinerary($request->user(), $id);

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa lịch trình.',
            'data' => null,
        ]);
    }

    public function recalculateRoute(Request $request, int $id): JsonResponse
    {
        $itinerary = $this->tripService->recalculateRoute($request->user(), $id);

        return response()->json([
            'success' => true,
            'message' => 'Đã tính lại tuyến đường tối ưu.',
            'data' => $this->tripService->formatItinerary($itinerary),
        ]);
    }

    public function share(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'caption' => ['nullable', 'string', 'max:1500'],
            'visibility' => ['nullable', 'string', 'in:public,followers'],
        ]);

        $res = $this->tripService->shareToSocial($request->user(), $id, $validated);

        return response()->json([
            'success' => true,
            'message' => 'Đã chia sẻ lịch trình lên Mạng xã hội SocialTravelBooking!',
            'data' => $res,
        ], 201);
    }

    public function clonePublic(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['nullable', 'string', 'max:200'],
            'start_date' => ['nullable', 'date'],
            'travelers_count' => ['nullable', 'integer', 'min:1', 'max:20'],
            'budget_vnd' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
        ]);

        $cloned = $this->tripService->cloneItinerary($request->user(), $id, $validated);

        return response()->json([
            'success' => true,
            'message' => 'Đã sao chép lịch trình về tài khoản của bạn!',
            'data' => $this->tripService->formatItinerary($cloned),
        ], 201);
    }

    // ── Group Expense Tracker (Tab Chi tiêu) ──────────────────────

    public function listExpenses(Request $request, int $id): JsonResponse
    {
        $itinerary = $this->tripService->getItinerary($id, $request->user(), true);

        return response()->json([
            'success' => true,
            'message' => 'Lấy sổ chi tiêu chuyến đi thành công.',
            'data' => $this->expenseService->getSummary($itinerary),
        ]);
    }

    public function updateMembers(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'members' => ['required', 'array', 'min:1', 'max:20'],
        ]);

        $itinerary = $this->tripService->getItinerary($id, $request->user(), true);
        $this->expenseService->updateMembers($itinerary, $validated['members']);

        return response()->json([
            'success' => true,
            'message' => 'Đã cập nhật danh sách thành viên nhóm.',
            'data' => $this->expenseService->getSummary($itinerary->fresh()),
        ]);
    }

    public function storeExpense(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'category' => ['nullable', 'string', 'in:food,stay,transport,ticket,shopping,other'],
            'amount_vnd' => ['required', 'integer', 'min:1000', 'max:1000000000'],
            'expense_date' => ['nullable', 'date'],
            'day_number' => ['nullable', 'integer', 'min:1', 'max:14'],
            'paid_by' => ['required', 'string', 'max:80'],
            'split_type' => ['nullable', 'string', 'in:equal,custom'],
            'split_between' => ['nullable', 'array'],
            'is_settled' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $itinerary = $this->tripService->getItinerary($id, $request->user(), true);
        $summary = $this->expenseService->addExpense($request->user(), $itinerary, $validated);

        return response()->json([
            'success' => true,
            'message' => 'Đã ghi nhận khoản chi tiêu.',
            'data' => $summary,
        ], 201);
    }

    public function updateExpense(Request $request, int $id, int $expenseId): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:200'],
            'category' => ['sometimes', 'string', 'in:food,stay,transport,ticket,shopping,other'],
            'amount_vnd' => ['sometimes', 'integer', 'min:1000', 'max:1000000000'],
            'expense_date' => ['nullable', 'date'],
            'day_number' => ['nullable', 'integer', 'min:1', 'max:14'],
            'paid_by' => ['sometimes', 'string', 'max:80'],
            'split_type' => ['sometimes', 'string', 'in:equal,custom'],
            'split_between' => ['nullable', 'array'],
            'is_settled' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $itinerary = $this->tripService->getItinerary($id, $request->user(), true);
        $summary = $this->expenseService->updateExpense($itinerary, $expenseId, $validated);

        return response()->json([
            'success' => true,
            'message' => 'Đã cập nhật khoản chi tiêu.',
            'data' => $summary,
        ]);
    }

    public function destroyExpense(Request $request, int $id, int $expenseId): JsonResponse
    {
        $itinerary = $this->tripService->getItinerary($id, $request->user(), true);
        $summary = $this->expenseService->deleteExpense($itinerary, $expenseId);

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa khoản chi tiêu.',
            'data' => $summary,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function itineraryValidationRules(bool $isCreate): array
    {
        $req = $isCreate ? 'required' : 'sometimes';

        return [
            'title' => [$req, 'string', 'max:200'],
            'province_slug' => [$req, 'string', 'max:80'],
            'province_name' => ['nullable', 'string', 'max:120'],
            'hub_slug' => ['nullable', 'string', 'max:80'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'days_count' => ['nullable', 'integer', 'min:1', 'max:14'],
            'travelers_count' => ['nullable', 'integer', 'min:1', 'max:20'],
            'group_type' => ['nullable', 'string', 'in:solo,couple,friends,family,company,unknown'],
            'budget_vnd' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'pace' => ['nullable', 'string', 'in:relaxed,moderate,packed'],
            'preferences' => ['nullable', 'array'],
            'members' => ['nullable', 'array'],
            'origin_mode' => ['nullable', 'string', 'in:manual,ai_generated'],
            'ai_prompt' => ['nullable', 'string', 'max:1000'],
            'is_public' => ['nullable', 'boolean'],
            'items' => ['nullable', 'array', 'max:120'],
            'items.*.day_number' => ['required', 'integer', 'min:1', 'max:14'],
            'items.*.sort_order' => ['nullable', 'integer', 'min:1', 'max:100'],
            'items.*.time_slot' => ['nullable', 'string', 'in:morning,lunch,afternoon,dinner,evening,stay'],
            'items.*.start_time' => ['nullable', 'string', 'max:10'],
            'items.*.duration_min' => ['nullable', 'integer', 'min:15', 'max:600'],
            'items.*.poi_id' => ['nullable', 'integer', 'exists:vietnam_pois,id'],
            'items.*.service_id' => ['nullable', 'integer', 'exists:services,id'],
            'items.*.external_id' => ['nullable', 'string', 'max:120'],
            'items.*.custom_name' => ['required', 'string', 'max:255'],
            'items.*.address' => ['nullable', 'string', 'max:500'],
            'items.*.lat' => ['required', 'numeric', 'between:7,24.5'],
            'items.*.lng' => ['required', 'numeric', 'between:101.5,111'],
            'items.*.poi_category' => ['nullable', 'string', 'max:40'],
            'items.*.price_source' => ['nullable', 'string', 'max:40'],
            'items.*.estimated_cost_vnd' => ['nullable', 'integer', 'min:0', 'max:500000000'],
            'items.*.estimated_cost_low_vnd' => ['nullable', 'integer', 'min:0'],
            'items.*.estimated_cost_high_vnd' => ['nullable', 'integer', 'min:0'],
            'items.*.image_url' => ['nullable', 'string', 'max:2000'],
            'items.*.notes' => ['nullable', 'string', 'max:1000'],
            'items.*.ai_reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}

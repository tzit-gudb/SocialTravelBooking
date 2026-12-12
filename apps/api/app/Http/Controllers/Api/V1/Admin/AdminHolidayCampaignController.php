<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Events\CampaignUpdated;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpsertHolidayCampaignRequest;
use App\Models\HolidayCampaign;
use App\Services\CampaignLifecycleService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminHolidayCampaignController extends Controller
{
    public function __construct(
        private readonly CampaignLifecycleService $campaignLifecycle
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->campaignLifecycle->sync();

        $search = trim((string) $request->query('q', ''));
        $status = trim((string) $request->query('status', ''));

        $query = HolidayCampaign::query()
            ->orderByDesc('priority')
            ->orderByDesc('starts_at');

        if ($status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }

        if ($search !== '') {
            $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $search).'%';
            $query->where(function ($sub) use ($like) {
                $sub->where('name', 'ilike', $like)
                    ->orWhere('badge_text', 'ilike', $like)
                    ->orWhere('slug', 'ilike', $like);
            });
        }

        return response()->json([
            'success' => true,
            'data' => $query->get(),
        ]);
    }

    public function store(UpsertHolidayCampaignRequest $request): JsonResponse
    {
        $data = $request->validated();
        if (($data['status'] ?? 'draft') === 'active' && Carbon::parse($data['ends_at'])->isPast()) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể kích hoạt chương trình khuyến mãi có thời gian kết thúc trong quá khứ.',
            ], 422);
        }

        $campaign = HolidayCampaign::create($data);
        $this->broadcastCampaignChange($campaign, 'created');

        return response()->json([
            'success' => true,
            'message' => 'Đã tạo chương trình khuyến mãi mới thành công.',
            'data' => $campaign,
        ], 201);
    }

    public function update(UpsertHolidayCampaignRequest $request, int $id): JsonResponse
    {
        $campaign = HolidayCampaign::find($id);
        if (! $campaign) {
            return response()->json(['success' => false, 'message' => 'Không tìm thấy chương trình khuyến mãi.'], 404);
        }

        $data = $request->validated();
        if (($data['status'] ?? $campaign->status) === 'active' && Carbon::parse($data['ends_at'])->isPast()) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể kích hoạt chương trình khuyến mãi có thời gian kết thúc trong quá khứ.',
            ], 422);
        }

        $campaign->update($data);
        $fresh = $campaign->fresh();
        $this->broadcastCampaignChange($fresh, 'updated');

        return response()->json([
            'success' => true,
            'message' => 'Đã cập nhật chương trình khuyến mãi thành công.',
            'data' => $fresh,
        ]);
    }

    public function reopen(Request $request, int $id): JsonResponse
    {
        $campaign = HolidayCampaign::find($id);
        if (! $campaign) {
            return response()->json(['success' => false, 'message' => 'Không tìm thấy chương trình khuyến mãi.'], 404);
        }

        $validated = $request->validate([
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after:starts_at', 'after:now'],
        ], [
            'starts_at.required' => 'Vui lòng chọn thời gian bắt đầu mới.',
            'ends_at.required' => 'Vui lòng chọn thời gian kết thúc mới.',
            'ends_at.after' => 'Thời gian kết thúc phải lớn hơn thời điểm hiện tại và sau thời gian bắt đầu.',
        ]);

        $campaign->update([
            'starts_at' => $validated['starts_at'],
            'ends_at' => $validated['ends_at'],
            'status' => 'active',
        ]);

        $fresh = $campaign->fresh();
        $this->broadcastCampaignChange($fresh, 'reopened');

        return response()->json([
            'success' => true,
            'message' => 'Đã mở lại chương trình khuyến mãi thành công.',
            'data' => $fresh,
        ]);
    }

    public function destroy(int $id): JsonResponse
    {
        $campaign = HolidayCampaign::find($id);
        if (! $campaign) {
            return response()->json(['success' => false, 'message' => 'Không tìm thấy chương trình khuyến mãi.'], 404);
        }

        $campaign->delete();
        $this->broadcastCampaignChange(null, 'deleted');

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa chương trình khuyến mãi thành công.',
        ]);
    }

    private function broadcastCampaignChange(?HolidayCampaign $campaign, string $action): void
    {
        try {
            CampaignUpdated::dispatch($campaign, $action);
        } catch (\Throwable) {
            // Không làm gián đoạn phản hồi HTTP nếu Reverb tạm offline
        }
    }
}

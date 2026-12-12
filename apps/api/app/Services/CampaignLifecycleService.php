<?php

namespace App\Services;

use App\Events\CampaignUpdated;
use App\Models\HolidayCampaign;
use App\Models\ServicePromotion;
use Illuminate\Support\Facades\Cache;

class CampaignLifecycleService
{
    private const THROTTLE_KEY = 'stb:campaigns:last_sync_ts';

    private const THROTTLE_SECONDS = 60;

    /**
     * Đồng bộ trạng thái chiến dịch khuyến mãi:
     * - Tự động kích hoạt chiến dịch scheduled/upcoming đã đến giờ starts_at.
     * - Tự động chuyển sang 'ended' và tắt service_promotions khi ends_at < now().
     *
     * @return array{activated: int, ended: int, deactivated_promotions: int}
     */
    public function sync(bool $force = false): array
    {
        if (! $force) {
            $lastRun = (int) Cache::get(self::THROTTLE_KEY, 0);
            if ($lastRun > 0 && (time() - $lastRun) < self::THROTTLE_SECONDS) {
                return ['activated' => 0, 'ended' => 0, 'deactivated_promotions' => 0];
            }
            Cache::put(self::THROTTLE_KEY, time(), self::THROTTLE_SECONDS);
        }

        $now = now();

        // 1. Activate scheduled/upcoming campaigns whose start time has arrived
        $activatedCount = HolidayCampaign::query()
            ->whereIn('status', ['scheduled', 'upcoming'])
            ->where('starts_at', '<=', $now)
            ->where('ends_at', '>=', $now)
            ->update(['status' => 'active']);

        // 2. End active/scheduled/upcoming campaigns past their end date
        $endedCampaignIds = HolidayCampaign::query()
            ->whereIn('status', ['active', 'scheduled', 'upcoming'])
            ->where('ends_at', '<', $now)
            ->pluck('id');

        $endedCount = 0;
        $deactivatedPromotions = 0;

        if ($endedCampaignIds->isNotEmpty()) {
            $endedCount = HolidayCampaign::query()
                ->whereIn('id', $endedCampaignIds)
                ->update(['status' => 'ended']);

            $deactivatedPromotions = ServicePromotion::query()
                ->whereIn('holiday_campaign_id', $endedCampaignIds)
                ->where('is_active', true)
                ->update(['is_active' => false]);
        }

        if ($activatedCount > 0 || $endedCount > 0 || $deactivatedPromotions > 0) {
            AppCacheService::invalidate(AppCacheService::NS_CATALOG_CAMPAIGNS);
            AppCacheService::invalidateAdminDashboard();
            AppCacheService::invalidateProviderDashboard();

            try {
                CampaignUpdated::dispatch(null, 'synced');
            } catch (\Throwable) {
                // Không làm gián đoạn luồng đồng bộ nếu Reverb tạm offline
            }
        }

        return [
            'activated' => $activatedCount,
            'ended' => $endedCount,
            'deactivated_promotions' => $deactivatedPromotions,
        ];
    }
}

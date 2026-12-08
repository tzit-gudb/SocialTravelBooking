<?php

namespace App\Console\Commands;

use App\Models\HolidayCampaign;
use App\Models\ServicePromotion;
use App\Services\AppCacheService;
use Illuminate\Console\Command;

class SyncCampaignStatusesCommand extends Command
{
    protected $signature = 'campaigns:sync-status';

    protected $description = 'Tự động kích hoạt/đóng các chiến dịch khuyến mãi (holiday_campaigns) và đồng bộ khuyến mãi dịch vụ hết hạn';

    public function handle(): int
    {
        $now = now();

        // 1. Activate scheduled/upcoming campaigns whose start time has arrived
        $activatedCount = HolidayCampaign::query()
            ->whereIn('status', ['scheduled', 'upcoming'])
            ->where('starts_at', '<=', $now)
            ->where('ends_at', '>=', $now)
            ->update(['status' => 'active']);

        // 2. End active/scheduled campaigns past their end date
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
        }

        $this->info("Đồng bộ chiến dịch hoàn tất: kích hoạt {$activatedCount}, kết thúc {$endedCount}, tắt {$deactivatedPromotions} ưu đãi dịch vụ.");

        return self::SUCCESS;
    }
}

<?php

namespace App\Console\Commands;

use App\Services\CampaignLifecycleService;
use Illuminate\Console\Command;

class SyncCampaignStatusesCommand extends Command
{
    protected $signature = 'campaigns:sync-status';

    protected $description = 'Tự động kích hoạt/đóng các chiến dịch khuyến mãi (holiday_campaigns) và đồng bộ khuyến mãi dịch vụ hết hạn';

    public function handle(CampaignLifecycleService $lifecycle): int
    {
        $result = $lifecycle->sync(force: true);

        $this->info("Đồng bộ chiến dịch hoàn tất: kích hoạt {$result['activated']}, kết thúc {$result['ended']}, tắt {$result['deactivated_promotions']} ưu đãi dịch vụ.");

        return self::SUCCESS;
    }
}

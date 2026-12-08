<?php

namespace App\Console\Commands;

use App\Services\BookingService;
use Illuminate\Console\Command;

class AutoCompleteCheckoutsCommand extends Command
{
    protected $signature = 'bookings:auto-complete-checkouts {--grace-hours=2 : Grace period after scheduled checkout time} {--requested-timeout=4 : Hours after tourist checkout request before auto-completing}';

    protected $description = 'Tự động hoàn thành các đơn checked_in quá hạn trả phòng/trả xe, giải phóng tồn kho và tất toán Escrow';

    public function handle(BookingService $bookingService): int
    {
        $graceHours = max(0, (int) $this->option('grace-hours'));
        $requestedTimeout = max(1, (int) $this->option('requested-timeout'));

        $completedCount = $bookingService->autoCompleteOverdueCheckouts($graceHours, $requestedTimeout);
        $this->info("Đã tự động hoàn thành {$completedCount} đơn quá hạn check-out.");

        return self::SUCCESS;
    }
}

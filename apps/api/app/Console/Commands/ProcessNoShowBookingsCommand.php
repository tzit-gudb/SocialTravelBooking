<?php

namespace App\Console\Commands;

use App\Services\BookingService;
use Illuminate\Console\Command;

class ProcessNoShowBookingsCommand extends Command
{
    protected $signature = 'bookings:process-no-shows';

    protected $description = 'Tự động đánh dấu No-Show cho các đơn confirmed quá ngày sử dụng nhưng chưa check-in và giải phóng tồn kho';

    public function handle(BookingService $bookingService): int
    {
        $processedCount = $bookingService->processNoShowBookings();
        $this->info("Đã xử lý {$processedCount} đơn không đến nhận dịch vụ (No-Show).");

        return self::SUCCESS;
    }
}

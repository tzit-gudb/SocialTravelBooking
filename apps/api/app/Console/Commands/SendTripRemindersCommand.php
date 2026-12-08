<?php

namespace App\Console\Commands;

use App\Models\Booking;
use App\Services\TransactionalMailService;
use Illuminate\Console\Command;

class SendTripRemindersCommand extends Command
{
    protected $signature = 'mail:send-trip-reminders';

    protected $description = 'Gửi email nhắc lịch khởi hành (kèm QR vé điện tử) cho các đơn confirmed trong vòng 24 giờ tới';

    public function handle(TransactionalMailService $mailService): int
    {
        $today = now()->startOfDay();
        $tomorrow = now()->addHours(24)->endOfDay();

        $bookings = Booking::query()
            ->where('status', 'confirmed')
            ->whereNull('reminder_sent_at')
            ->whereDate('start_date', '>=', $today->format('Y-m-d'))
            ->whereDate('start_date', '<=', $tomorrow->format('Y-m-d'))
            ->with([
                'user:id,email',
                'service:id,name,type,address',
                'service.policies:id,name,rule_key,rule_config',
                'provider:id,business_name,phone,address',
            ])
            ->get();

        $sentCount = 0;

        foreach ($bookings as $booking) {
            if ($mailService->sendTripReminder($booking)) {
                $booking->update(['reminder_sent_at' => now()]);
                $sentCount++;
            }
        }

        $this->info("Đã đưa {$sentCount} email nhắc lịch chuyến đi vào hàng đợi.");

        return self::SUCCESS;
    }
}

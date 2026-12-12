<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
|--------------------------------------------------------------------------
| Native Laravel Automation Schedule (Booking, Inventory, Campaigns & Mail)
|--------------------------------------------------------------------------
*/

// 1. Tự động hủy đơn chờ thanh toán quá hạn 10 phút & hoàn trả slot tồn kho
Schedule::command('bookings:expire-unpaid')
    ->everyMinute()
    ->withoutOverlapping();

// 2. Tự động hoàn thành đơn checked_in quá hạn trả phòng/xe & giải ngân Escrow
Schedule::command('bookings:auto-complete-checkouts')
    ->everyFifteenMinutes()
    ->withoutOverlapping();

// 3. Tự động xử lý đơn confirmed quá ngày nhưng khách không đến (No-Show)
Schedule::command('bookings:process-no-shows')
    ->everyThirtyMinutes()
    ->withoutOverlapping();

// 4. Gửi email nhắc lịch chuyến đi (24h trước khởi hành) & mời đánh giá (3h sau hoàn thành)
Schedule::command('mail:send-trip-reminders')
    ->hourly()
    ->withoutOverlapping();

Schedule::command('mail:send-review-prompts')
    ->hourly()
    ->withoutOverlapping();

// 5. Đồng bộ trạng thái chiến dịch khuyến mãi mỗi 5 phút & dọn tệp media mồ côi hằng ngày
Schedule::command('campaigns:sync-status')
    ->everyFiveMinutes()
    ->withoutOverlapping();

Schedule::command('media:cleanup-orphans')
    ->dailyAt('03:00')
    ->withoutOverlapping();

// 6. Gửi báo cáo tổng kết vận hành tuần cho Nhà cung cấp vào sáng Thứ 2 hằng tuần
Schedule::command('mail:send-provider-weekly-digests')
    ->weeklyOn(1, '08:00')
    ->withoutOverlapping();

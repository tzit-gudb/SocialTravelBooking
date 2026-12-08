<?php

namespace App\Console\Commands;

use App\Enums\ProviderStatus;
use App\Models\Booking;
use App\Models\ProviderProfile;
use App\Models\Review;
use App\Models\Wallet;
use App\Services\TransactionalMailService;
use Illuminate\Console\Command;

class SendProviderWeeklyDigestsCommand extends Command
{
    protected $signature = 'mail:send-provider-weekly-digests';

    protected $description = 'Gửi báo cáo tổng kết vận hành 7 ngày qua qua email cho toàn bộ Nhà cung cấp đã được duyệt';

    public function handle(TransactionalMailService $mailService): int
    {
        $periodEnd = now();
        $periodStart = $periodEnd->copy()->subDays(7);
        $periodLabel = $periodStart->format('d/m').' - '.$periodEnd->format('d/m/Y');

        $providers = ProviderProfile::query()
            ->where('status', ProviderStatus::Approved->value)
            ->with('user:id,email')
            ->get();

        if ($providers->isEmpty()) {
            $this->info('Không có đối tác nào đủ điều kiện nhận báo cáo tuần.');

            return self::SUCCESS;
        }

        $providerIds = $providers->pluck('id')->all();
        $userIds = $providers->pluck('user_id')->filter()->all();

        // Aggregate bookings per provider in 1 query
        $bookingStats = Booking::query()
            ->whereIn('provider_id', $providerIds)
            ->whereBetween('created_at', [$periodStart, $periodEnd])
            ->selectRaw("provider_id, COUNT(*) as total_count, COUNT(*) FILTER (WHERE status = 'completed') as completed_count, COALESCE(SUM(total_amount) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed')), 0) as revenue")
            ->groupBy('provider_id')
            ->get()
            ->keyBy('provider_id');

        // Aggregate reviews per provider in 1 query
        $reviewStats = Review::query()
            ->join('services', 'services.id', '=', 'reviews.service_id')
            ->whereIn('services.provider_id', $providerIds)
            ->selectRaw('services.provider_id as provider_id, ROUND(AVG(reviews.rating)::numeric, 1) as avg_rating, COUNT(*) FILTER (WHERE reviews.created_at >= ?) as new_reviews_count', [$periodStart])
            ->groupBy('services.provider_id')
            ->get()
            ->keyBy('provider_id');

        // Fetch wallets in 1 query
        $wallets = Wallet::query()
            ->whereIn('user_id', $userIds)
            ->get(['user_id', 'balance', 'locked_balance'])
            ->keyBy('user_id');

        $sentCount = 0;

        foreach ($providers as $provider) {
            $bStat = $bookingStats->get($provider->id);
            $rStat = $reviewStats->get($provider->id);
            $wallet = $wallets->get($provider->user_id);

            $digest = [
                'provider_name' => $provider->business_name ?: 'Đối tác',
                'period_label' => $periodLabel,
                'bookings_count' => (int) ($bStat?->total_count ?? 0),
                'completed_count' => (int) ($bStat?->completed_count ?? 0),
                'weekly_revenue_formatted' => $mailService->formatVnd((float) ($bStat?->revenue ?? 0)),
                'rating_avg' => $rStat?->avg_rating !== null ? number_format((float) $rStat->avg_rating, 1) : '—',
                'new_reviews_count' => (int) ($rStat?->new_reviews_count ?? 0),
                'wallet_balance_formatted' => $mailService->formatVnd((float) ($wallet?->balance ?? 0)),
                'wallet_locked_formatted' => $mailService->formatVnd((float) ($wallet?->locked_balance ?? 0)),
                'dashboard_url' => $mailService->portalUrl('/provider/dashboard'),
            ];

            if ($mailService->sendProviderWeeklyDigest($provider, $digest)) {
                $sentCount++;
            }
        }

        $this->info("Đã đưa {$sentCount} email báo cáo tuần cho Nhà cung cấp vào hàng đợi.");

        return self::SUCCESS;
    }
}

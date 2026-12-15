<?php

namespace App\Http\Controllers\Api\V1\Provider;

use App\Enums\ServiceStatus;
use App\Http\Controllers\Controller;
use App\Services\AppCacheService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProviderBadgeController extends Controller
{
    private const CACHE_TTL_SECONDS = 30;

    /**
     * GET /api/v1/provider/badges
     * Trả về số lượng badge thời gian thực cho toàn bộ Sidebar của Nhà cung cấp hiện tại.
     */
    public function index(Request $request): JsonResponse
    {
        $provider = $request->user()?->providerProfile;
        if (! $provider) {
            return response()->json([
                'success' => true,
                'data' => [
                    'total_services' => 0,
                    'active_services' => 0,
                    'pending_services' => 0,
                    'rejected_services' => 0,
                    'actionable_bookings' => 0,
                    'unreplied_reviews' => 0,
                    'paid_withdrawals' => 0,
                    'open_campaigns' => 0,
                    'unread_messages' => 0,
                ],
            ]);
        }

        $providerId = (int) $provider->id;

        $counts = AppCacheService::remember(
            AppCacheService::NS_PROVIDER_BADGES,
            "provider:{$providerId}",
            self::CACHE_TTL_SECONDS,
            function () use ($providerId): array {
                $now = now()->toDateTimeString();
                $isPgsql = DB::getDriverName() === 'pgsql';

                if ($isPgsql) {
                    $svc = DB::selectOne(
                        <<<'SQL'
                        SELECT
                            COUNT(*) AS total_services,
                            COUNT(*) FILTER (WHERE status = ?) AS active_services,
                            COUNT(*) FILTER (WHERE status = ?) AS pending_services,
                            COUNT(*) FILTER (WHERE status = ?) AS rejected_services
                        FROM services
                        WHERE provider_id = ? AND deleted_at IS NULL
                        SQL,
                        [
                            ServiceStatus::Active->value,
                            ServiceStatus::PendingReview->value,
                            ServiceStatus::Rejected->value,
                            $providerId,
                        ]
                    );

                    $ops = DB::selectOne(
                        <<<'SQL'
                        SELECT
                            (SELECT COUNT(*) FROM bookings WHERE provider_id = ? AND status IN ('confirmed', 'checked_in')) AS actionable_bookings,
                            (SELECT COUNT(*) FROM reviews r INNER JOIN services s ON s.id = r.service_id WHERE s.provider_id = ? AND s.deleted_at IS NULL AND r.is_hidden = FALSE AND (r.provider_reply IS NULL OR TRIM(r.provider_reply) = '')) AS unreplied_reviews,
                            (SELECT COUNT(*) FROM withdrawal_requests WHERE provider_id = ? AND status = 'paid') AS paid_withdrawals,
                            (SELECT COUNT(*) FROM holiday_campaigns WHERE status = 'active' AND ends_at >= ?) AS open_campaigns,
                            (SELECT COALESCE(SUM(provider_unread_count), 0) FROM conversations WHERE provider_id = ?) AS unread_messages
                        SQL,
                        [$providerId, $providerId, $providerId, $now, $providerId]
                    );
                } else {
                    $svc = DB::selectOne(
                        <<<'SQL'
                        SELECT
                            COUNT(*) AS total_services,
                            SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS active_services,
                            SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS pending_services,
                            SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS rejected_services
                        FROM services
                        WHERE provider_id = ? AND deleted_at IS NULL
                        SQL,
                        [
                            ServiceStatus::Active->value,
                            ServiceStatus::PendingReview->value,
                            ServiceStatus::Rejected->value,
                            $providerId,
                        ]
                    );

                    $ops = DB::selectOne(
                        <<<'SQL'
                        SELECT
                            (SELECT COUNT(*) FROM bookings WHERE provider_id = ? AND status IN ('confirmed', 'checked_in')) AS actionable_bookings,
                            (SELECT COUNT(*) FROM reviews r INNER JOIN services s ON s.id = r.service_id WHERE s.provider_id = ? AND s.deleted_at IS NULL AND r.is_hidden = 0 AND (r.provider_reply IS NULL OR TRIM(r.provider_reply) = '')) AS unreplied_reviews,
                            (SELECT COUNT(*) FROM withdrawal_requests WHERE provider_id = ? AND status = 'paid') AS paid_withdrawals,
                            (SELECT COUNT(*) FROM holiday_campaigns WHERE status = 'active' AND ends_at >= ?) AS open_campaigns,
                            (SELECT COALESCE(SUM(provider_unread_count), 0) FROM conversations WHERE provider_id = ?) AS unread_messages
                        SQL,
                        [$providerId, $providerId, $providerId, $now, $providerId]
                    );
                }

                return [
                    'total_services' => (int) ($svc->total_services ?? 0),
                    'active_services' => (int) ($svc->active_services ?? 0),
                    'pending_services' => (int) ($svc->pending_services ?? 0),
                    'rejected_services' => (int) ($svc->rejected_services ?? 0),
                    'actionable_bookings' => (int) ($ops->actionable_bookings ?? 0),
                    'unreplied_reviews' => (int) ($ops->unreplied_reviews ?? 0),
                    'paid_withdrawals' => (int) ($ops->paid_withdrawals ?? 0),
                    'open_campaigns' => (int) ($ops->open_campaigns ?? 0),
                    'unread_messages' => (int) ($ops->unread_messages ?? 0),
                ];
            }
        );

        return response()->json([
            'success' => true,
            'data' => $counts,
        ]);
    }
}

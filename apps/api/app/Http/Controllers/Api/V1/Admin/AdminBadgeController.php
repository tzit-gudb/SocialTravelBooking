<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Http\Controllers\Controller;
use App\Services\AppCacheService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class AdminBadgeController extends Controller
{
    private const CACHE_TTL_SECONDS = 30;

    /**
     * GET /api/v1/admin/badges
     * Trả về số lượng badge cần xử lý cho toàn bộ Sidebar Admin trong 1 truy vấn gọn nhẹ (có cache).
     */
    public function index(): JsonResponse
    {
        $counts = AppCacheService::remember(
            AppCacheService::NS_ADMIN_BADGES,
            'summary',
            self::CACHE_TTL_SECONDS,
            function (): array {
                $isPgsql = DB::getDriverName() === 'pgsql';

                if ($isPgsql) {
                    $row = DB::selectOne(
                        <<<'SQL'
                        SELECT
                            (SELECT COUNT(*) FILTER (WHERE status = ?) FROM provider_profiles) AS pending_kyc,
                            (SELECT COUNT(*) FILTER (WHERE status = ? AND deleted_at IS NULL) FROM services) AS pending_services,
                            (SELECT COUNT(*) FILTER (WHERE status IN ('pending', 'disputed')) FROM withdrawal_requests) AS pending_withdrawals,
                            (SELECT COUNT(*) FILTER (WHERE status = 'pending') FROM content_reports) AS pending_reports,
                            (SELECT COUNT(*) FILTER (WHERE status IN ('confirmed', 'checked_in')) FROM bookings) AS actionable_bookings
                        SQL,
                        [
                            ProviderStatus::Pending->value,
                            ServiceStatus::PendingReview->value,
                        ]
                    );
                } else {
                    $row = DB::selectOne(
                        <<<'SQL'
                        SELECT
                            (SELECT SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) FROM provider_profiles) AS pending_kyc,
                            (SELECT SUM(CASE WHEN status = ? AND deleted_at IS NULL THEN 1 ELSE 0 END) FROM services) AS pending_services,
                            (SELECT SUM(CASE WHEN status IN ('pending', 'disputed') THEN 1 ELSE 0 END) FROM withdrawal_requests) AS pending_withdrawals,
                            (SELECT SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) FROM content_reports) AS pending_reports,
                            (SELECT SUM(CASE WHEN status IN ('confirmed', 'checked_in') THEN 1 ELSE 0 END) FROM bookings) AS actionable_bookings
                        SQL,
                        [
                            ProviderStatus::Pending->value,
                            ServiceStatus::PendingReview->value,
                        ]
                    );
                }

                return [
                    'pending_kyc' => (int) ($row->pending_kyc ?? 0),
                    'pending_services' => (int) ($row->pending_services ?? 0),
                    'pending_withdrawals' => (int) ($row->pending_withdrawals ?? 0),
                    'pending_reports' => (int) ($row->pending_reports ?? 0),
                    'actionable_bookings' => (int) ($row->actionable_bookings ?? 0),
                ];
            }
        );

        return response()->json([
            'success' => true,
            'data' => $counts,
        ]);
    }
}

<?php

namespace App\Providers;

use App\Enums\ServiceStatus;
use App\Events\ContentReportCreated;
use App\Events\ServiceModerationUpdated;
use App\Models\Amenity;
use App\Models\Booking;
use App\Models\BusinessType;
use App\Models\Category;
use App\Models\ContentReport;
use App\Models\Coupon;
use App\Models\HolidayCampaign;
use App\Models\Location;
use App\Models\Post;
use App\Models\ProviderProfile;
use App\Models\Service;
use App\Models\ServiceInclusion;
use App\Models\ServicePolicy;
use App\Models\User;
use App\Services\AppCacheService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Model::preventLazyLoading(! $this->app->isProduction());
        $this->registerCacheInvalidationListeners();
        $this->registerRealtimeModelListeners();
    }

    /**
     * Tự động phát sóng realtime cho Admin khi có báo cáo vi phạm mới hoặc dịch vụ mới gửi duyệt.
     */
    private function registerRealtimeModelListeners(): void
    {
        ContentReport::created(function (ContentReport $report): void {
            try {
                ContentReportCreated::dispatch($report);
            } catch (\Throwable $e) {
                Log::warning('Không thể phát ContentReportCreated: '.$e->getMessage());
            }
        });

        Service::saved(function (Service $service): void {
            if (
                ($service->wasRecentlyCreated || $service->wasChanged('status'))
                && $service->status === ServiceStatus::PendingReview->value
            ) {
                try {
                    ServiceModerationUpdated::dispatch($service, 'submitted');
                } catch (\Throwable $e) {
                    Log::warning('Không thể phát ServiceModerationUpdated (submitted): '.$e->getMessage());
                }
            }
        });
    }

    /**
     * Tự động vô hiệu hóa cache danh mục công khai & Admin Dashboard khi dữ liệu thay đổi.
     */
    private function registerCacheInvalidationListeners(): void
    {
        $catalogBindings = [
            Location::class => [AppCacheService::NS_CATALOG_LOCATIONS],
            Category::class => [AppCacheService::NS_CATALOG_CATEGORIES],
            BusinessType::class => [AppCacheService::NS_CATALOG_BUSINESS_TYPES],
            Amenity::class => [AppCacheService::NS_CATALOG_AMENITIES],
            ServiceInclusion::class => [AppCacheService::NS_CATALOG_INCLUSIONS],
            ServicePolicy::class => [AppCacheService::NS_CATALOG_POLICIES],
            HolidayCampaign::class => [AppCacheService::NS_CATALOG_CAMPAIGNS],
        ];

        foreach ($catalogBindings as $modelClass => $namespaces) {
            $invalidate = static function () use ($namespaces): void {
                foreach ($namespaces as $ns) {
                    AppCacheService::invalidate($ns);
                }
            };

            $modelClass::saved($invalidate);
            $modelClass::deleted($invalidate);
        }

        // Các model tác động đến KPI/biểu đồ Admin Dashboard (và số lượng dịch vụ active theo điểm đến)
        $dashboardModels = [
            Service::class => [AppCacheService::NS_ADMIN_DASHBOARD, AppCacheService::NS_CATALOG_LOCATIONS],
            Booking::class => [AppCacheService::NS_ADMIN_DASHBOARD],
            ProviderProfile::class => [AppCacheService::NS_ADMIN_DASHBOARD],
            User::class => [AppCacheService::NS_ADMIN_DASHBOARD],
            Post::class => [AppCacheService::NS_ADMIN_DASHBOARD],
            ContentReport::class => [AppCacheService::NS_ADMIN_DASHBOARD],
            Coupon::class => [AppCacheService::NS_ADMIN_DASHBOARD],
        ];

        foreach ($dashboardModels as $modelClass => $namespaces) {
            $invalidate = static function () use ($namespaces): void {
                foreach ($namespaces as $ns) {
                    AppCacheService::invalidate($ns);
                }
            };

            $modelClass::saved($invalidate);
            $modelClass::deleted($invalidate);
        }
    }
}

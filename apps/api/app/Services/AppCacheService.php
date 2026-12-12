<?php

namespace App\Services;

use Closure;
use Illuminate\Support\Facades\Cache;

class AppCacheService
{
    public const NS_ADMIN_DASHBOARD = 'admin_dashboard';

    public const NS_PROVIDER_DASHBOARD = 'provider_dashboard';

    public const NS_ADMIN_BADGES = 'admin_badges';

    public const NS_PROVIDER_BADGES = 'provider_badges';

    public const NS_CATALOG_LOCATIONS = 'catalog_locations';

    public const NS_CATALOG_CATEGORIES = 'catalog_categories';

    public const NS_CATALOG_BUSINESS_TYPES = 'catalog_business_types';

    public const NS_CATALOG_AMENITIES = 'catalog_amenities';

    public const NS_CATALOG_INCLUSIONS = 'catalog_inclusions';

    public const NS_CATALOG_POLICIES = 'catalog_policies';

    public const NS_CATALOG_CAMPAIGNS = 'catalog_campaigns';

    /**
     * Đọc hoặc lưu cache theo namespace có version để vô hiệu hóa tức thời trên mọi driver (redis, file, database, array).
     *
     * @template T
     *
     * @param  Closure(): T  $callback
     * @return T
     */
    public static function remember(string $namespace, string $keySuffix, int $ttlSeconds, Closure $callback): mixed
    {
        $version = self::getVersion($namespace);
        $cacheKey = "stb:{$namespace}:v{$version}:{$keySuffix}";

        return Cache::remember($cacheKey, $ttlSeconds, $callback);
    }

    /**
     * Tăng số phiên bản của namespace một cách nguyên tử (atomic) -> toàn bộ cache key cũ lập tức hết hiệu lực.
     */
    public static function invalidate(string $namespace): void
    {
        $versionKey = self::versionKey($namespace);
        Cache::add($versionKey, 1);

        $incremented = Cache::increment($versionKey);
        if ($incremented === false) {
            $current = (int) Cache::get($versionKey, 1);
            Cache::forever($versionKey, $current + 1);
        }
    }

    public static function invalidateAdminDashboard(): void
    {
        self::invalidate(self::NS_ADMIN_DASHBOARD);
        self::invalidate(self::NS_ADMIN_BADGES);
    }

    public static function invalidateProviderDashboard(): void
    {
        self::invalidate(self::NS_PROVIDER_DASHBOARD);
        self::invalidate(self::NS_PROVIDER_BADGES);
    }

    public static function invalidateAllCatalogs(): void
    {
        foreach ([
            self::NS_CATALOG_LOCATIONS,
            self::NS_CATALOG_CATEGORIES,
            self::NS_CATALOG_BUSINESS_TYPES,
            self::NS_CATALOG_AMENITIES,
            self::NS_CATALOG_INCLUSIONS,
            self::NS_CATALOG_POLICIES,
            self::NS_CATALOG_CAMPAIGNS,
        ] as $ns) {
            self::invalidate($ns);
        }
    }

    private static function getVersion(string $namespace): int
    {
        return (int) Cache::get(self::versionKey($namespace), 1);
    }

    private static function versionKey(string $namespace): string
    {
        return "stb:ver:{$namespace}";
    }
}

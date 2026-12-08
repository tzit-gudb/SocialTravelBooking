<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

class CleanupOrphanMediaCommand extends Command
{
    protected $signature = 'media:cleanup-orphans {--hours=24 : Minimum age in hours before deleting unreferenced files} {--dry-run : Report orphan files without deleting them}';

    protected $description = 'Dọn dẹp các tệp media đã tải lên quá 24 giờ nhưng không còn được gắn với bản ghi nào trong cơ sở dữ liệu';

    public function handle(): int
    {
        $minAgeHours = max(1, (int) $this->option('hours'));
        $dryRun = (bool) $this->option('dry-run');
        $cutoffTimestamp = now()->subHours($minAgeHours)->getTimestamp();

        $disk = Storage::disk('public');
        $allFiles = array_values(array_filter(
            $disk->allFiles(),
            fn (string $path) => ! str_starts_with(basename($path), '.')
        ));

        if (empty($allFiles)) {
            $this->info('Không có tệp tin nào trong bộ nhớ public để kiểm tra.');

            return self::SUCCESS;
        }

        $referencedPaths = $this->collectReferencedRelativePaths();

        $deletedCount = 0;
        $freedBytes = 0;

        foreach ($allFiles as $filePath) {
            $normalized = ltrim(str_replace('\\', '/', $filePath), '/');
            if (isset($referencedPaths[$normalized])) {
                continue;
            }

            $lastModified = $disk->lastModified($filePath);
            if ($lastModified > $cutoffTimestamp) {
                continue;
            }

            $size = $disk->size($filePath);

            if (! $dryRun) {
                $disk->delete($filePath);
            }

            $deletedCount++;
            $freedBytes += $size;
        }

        $freedKb = round($freedBytes / 1024, 1);
        $prefix = $dryRun ? '[DRY-RUN] Tìm thấy' : 'Đã dọn dẹp';
        $this->info("{$prefix} {$deletedCount} tệp media mồ côi ({$freedKb} KB).");

        return self::SUCCESS;
    }

    /**
     * Collect all normalized relative storage paths currently referenced by database tables.
     *
     * @return array<string, bool>
     */
    private function collectReferencedRelativePaths(): array
    {
        $sources = [
            ['service_media', 'url'],
            ['post_media', 'url'],
            ['post_media', 'thumbnail_url'],
            ['users', 'avatar_url'],
            ['social_profiles', 'avatar_url'],
            ['social_profiles', 'cover_photo_url'],
            ['holiday_campaigns', 'banner_url'],
            ['locations', 'image_url'],
        ];

        $referenced = [];

        foreach ($sources as [$table, $column]) {
            if (! Schema::hasTable($table) || ! Schema::hasColumn($table, $column)) {
                continue;
            }

            $values = DB::table($table)->whereNotNull($column)->pluck($column);
            foreach ($values as $rawUrl) {
                $normalized = $this->extractRelativePublicPath((string) $rawUrl);
                if ($normalized !== '') {
                    $referenced[$normalized] = true;
                }
            }
        }

        return $referenced;
    }

    private function extractRelativePublicPath(string $rawUrl): string
    {
        $trimmed = trim($rawUrl);
        if ($trimmed === '') {
            return '';
        }

        $path = str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://')
            ? (string) (parse_url($trimmed, PHP_URL_PATH) ?? '')
            : $trimmed;

        $path = ltrim(str_replace('\\', '/', $path), '/');
        if (str_starts_with($path, 'storage/')) {
            $path = substr($path, strlen('storage/'));
        }

        return ltrim($path, '/');
    }
}

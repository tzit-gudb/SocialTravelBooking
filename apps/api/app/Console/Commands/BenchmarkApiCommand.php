<?php

namespace App\Console\Commands;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Enums\UserRole;
use App\Models\Service;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class BenchmarkApiCommand extends Command
{
    protected $signature = 'app:benchmark
        {--label=run : Label for this benchmark snapshot (before|after)}
        {--runs=10 : Number of iterations per endpoint}
        {--flush-cache : Flush application cache before each run to measure cold DB performance}
        {--save= : Optional JSON file path to save results}';

    protected $description = 'Đo số lượng SQL queries và thời gian phản hồi trung bình trên 5 endpoint nặng nhất';

    public function handle(Kernel $kernel): int
    {
        $label = (string) $this->option('label');
        $runs = max(1, (int) $this->option('runs'));
        $flushCacheEachRun = (bool) $this->option('flush-cache');

        $admin = User::query()->where('role', UserRole::Admin->value)->first();
        $tourist = User::query()->where('role', UserRole::Tourist->value)->first();
        $service = Service::query()
            ->where('status', ServiceStatus::Active->value)
            ->whereHas('provider', fn ($p) => $p->where('status', ProviderStatus::Approved->value))
            ->with(['roomTypes' => fn ($r) => $r->where('status', 'active')])
            ->first();

        $stayService = Service::query()
            ->where('status', ServiceStatus::Active->value)
            ->whereIn('type', ['hotel', 'homestay'])
            ->whereHas('provider', fn ($p) => $p->where('status', ProviderStatus::Approved->value))
            ->with(['roomTypes' => fn ($r) => $r->where('status', 'active')])
            ->first() ?? $service;

        if (! $service) {
            $this->error('Không tìm thấy dịch vụ active nào trong database để đo benchmark.');

            return self::FAILURE;
        }

        $startDate = now()->addDays(7)->format('Y-m-d');
        $endDate = now()->addDays(9)->format('Y-m-d');

        $previewPayload = [
            'service_id' => $stayService->id,
            'start_date' => $startDate,
            'end_date' => in_array($stayService->type, ['hotel', 'homestay'], true) ? $endDate : null,
            'quantity' => 1,
        ];
        if ($stayService->roomTypes->isNotEmpty()) {
            $previewPayload['room_type_id'] = $stayService->roomTypes->first()->id;
        }

        $scenarios = [
            [
                'name' => 'GET /api/v1/public/services (search + date filter)',
                'method' => 'GET',
                'uri' => "/api/v1/public/services?q=a&start_date={$startDate}&end_date={$endDate}&per_page=15",
                'user' => null,
                'payload' => [],
            ],
            [
                'name' => "GET /api/v1/public/services/{$service->id}",
                'method' => 'GET',
                'uri' => "/api/v1/public/services/{$service->id}",
                'user' => null,
                'payload' => [],
            ],
            [
                'name' => 'GET /api/v1/admin/dashboard',
                'method' => 'GET',
                'uri' => '/api/v1/admin/dashboard',
                'user' => $admin,
                'payload' => [],
            ],
            [
                'name' => 'GET /api/v1/social/posts',
                'method' => 'GET',
                'uri' => '/api/v1/social/posts?tab=for_you&per_page=15',
                'user' => $tourist,
                'payload' => [],
            ],
            [
                'name' => 'POST /api/v1/tourist/bookings/preview',
                'method' => 'POST',
                'uri' => '/api/v1/tourist/bookings/preview',
                'user' => $tourist,
                'payload' => $previewPayload,
            ],
            [
                'name' => 'GET /api/v1/public/locations',
                'method' => 'GET',
                'uri' => '/api/v1/public/locations',
                'user' => null,
                'payload' => [],
            ],
        ];

        $this->info("=== BENCHMARK [{$label}] ({$runs} runs/endpoint, flush-cache=".($flushCacheEachRun ? 'yes' : 'no').') ===');
        $this->line(sprintf(
            'Dataset: services=%d, bookings=%d, users=%d, posts=%d, reviews=%d',
            DB::table('services')->count(),
            DB::table('bookings')->count(),
            DB::table('users')->count(),
            DB::table('posts')->count(),
            DB::table('reviews')->count(),
        ));

        // Clear cache once before starting
        Cache::flush();

        $results = [];
        $tableRows = [];

        foreach ($scenarios as $scenario) {
            if ($scenario['user'] === null && str_contains($scenario['uri'], '/admin/')) {
                $this->warn("Bỏ qua {$scenario['name']} vì chưa có tài khoản admin.");

                continue;
            }
            if ($scenario['user'] === null && (str_contains($scenario['uri'], '/social/') || str_contains($scenario['uri'], '/tourist/'))) {
                $this->warn("Bỏ qua {$scenario['name']} vì chưa có tài khoản tourist.");

                continue;
            }

            $runTimes = [];
            $runSqlCounts = [];
            $runSqlTimes = [];
            $statusCode = 0;

            for ($i = 0; $i < $runs; $i++) {
                if ($flushCacheEachRun) {
                    Cache::flush();
                }

                $sqlCount = 0;
                $sqlTimeMs = 0.0;

                DB::flushQueryLog();
                DB::enableQueryLog();

                $request = Request::create(
                    $scenario['uri'],
                    $scenario['method'],
                    $scenario['method'] === 'GET' ? [] : $scenario['payload'],
                    [],
                    [],
                    ['HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json'],
                    $scenario['method'] === 'GET' ? null : json_encode($scenario['payload'])
                );

                if ($scenario['user'] instanceof User) {
                    $user = $scenario['user'];
                    Auth::setUser($user);
                    $request->setUserResolver(fn () => $user);
                } else {
                    Auth::logout();
                }

                $t0 = hrtime(true);
                $response = $kernel->handle($request);
                $elapsedMs = (hrtime(true) - $t0) / 1e6;

                $queries = DB::getQueryLog();
                DB::disableQueryLog();

                $sqlCount = count($queries);
                foreach ($queries as $q) {
                    $sqlTimeMs += (float) ($q['time'] ?? 0);
                }

                $statusCode = $response->getStatusCode();
                $runTimes[] = $elapsedMs;
                $runSqlCounts[] = $sqlCount;
                $runSqlTimes[] = $sqlTimeMs;
            }

            $avgTime = array_sum($runTimes) / count($runTimes);
            $firstTime = $runTimes[0];
            $warmTimes = count($runTimes) > 1 ? array_slice($runTimes, 1) : $runTimes;
            $warmAvgTime = array_sum($warmTimes) / count($warmTimes);
            $avgSql = array_sum($runSqlCounts) / count($runSqlCounts);
            $firstSql = $runSqlCounts[0];
            $warmSql = count($runSqlCounts) > 1 ? array_sum(array_slice($runSqlCounts, 1)) / (count($runSqlCounts) - 1) : $firstSql;
            $avgSqlTime = array_sum($runSqlTimes) / count($runSqlTimes);

            $results[] = [
                'endpoint' => $scenario['name'],
                'status' => $statusCode,
                'first_sql_count' => $firstSql,
                'warm_sql_count' => round($warmSql, 1),
                'avg_sql_count' => round($avgSql, 1),
                'first_ms' => round($firstTime, 2),
                'warm_avg_ms' => round($warmAvgTime, 2),
                'avg_ms' => round($avgTime, 2),
                'avg_sql_ms' => round($avgSqlTime, 2),
            ];

            $tableRows[] = [
                $scenario['name'],
                $statusCode,
                "{$firstSql} / ".round($warmSql, 1),
                round($avgSql, 1),
                round($firstTime, 2).' ms',
                round($warmAvgTime, 2).' ms',
                round($avgSqlTime, 2).' ms',
            ];
        }

        $this->table(
            ['Endpoint', 'HTTP', 'SQL (Cold/Warm)', 'SQL Avg', 'Cold Time', 'Warm Avg', 'SQL Time Avg'],
            $tableRows
        );

        $savePath = $this->option('save');
        if ($savePath) {
            $payload = [
                'label' => $label,
                'timestamp' => now()->toIso8601String(),
                'runs' => $runs,
                'flush_cache_each_run' => $flushCacheEachRun,
                'results' => $results,
            ];
            file_put_contents((string) $savePath, json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            $this->info("Đã lưu kết quả benchmark vào: {$savePath}");
        }

        return self::SUCCESS;
    }
}

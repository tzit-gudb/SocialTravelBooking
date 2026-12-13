<?php

namespace App\Services;

use App\Models\TripItinerary;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class HybridRoutingService
{
    /**
     * Tính khoảng cách, phút di chuyển và polyline GeoJSON cho một chuỗi tọa độ theo ngày.
     * Quy trình 2 tầng:
     *   1. Cache Redis 7 ngày (chuẩn hóa 5 chữ số thập phân)
     *   2. OSRM Demo Public (throttle <= 1 req/s, timeout 4s)
     *   3. Fallback tự động Haversine x 1.32 nếu OSRM lỗi/timeout/tắt
     *
     * @param  array<int, array{lat: float|int|string, lng: float|int|string}>  $points
     * @return array{
     *   legs: array<int, array{distance_km: float, travel_minutes: int, geometry: array<int, array{0: float, 1: float}>, source: string}>,
     *   total_distance_km: float,
     *   total_travel_minutes: int,
     *   source: string,
     *   cached: bool,
     *   attribution: string
     * }
     */
    public function routeSequence(array $points): array
    {
        $normalized = [];
        foreach ($points as $p) {
            if (! isset($p['lat'], $p['lng'])) {
                continue;
            }
            $normalized[] = [
                'lat' => round((float) $p['lat'], 5),
                'lng' => round((float) $p['lng'], 5),
            ];
        }

        if (count($normalized) < 2) {
            return [
                'legs' => [],
                'total_distance_km' => 0.0,
                'total_travel_minutes' => 0,
                'source' => 'none',
                'cached' => false,
                'attribution' => 'Routing by OSRM (Project OSRM)',
            ];
        }

        $cacheKey = 'trip:route:v1:'.sha1(json_encode($normalized));
        $ttlSeconds = max(1, (int) config('trip_planner.osrm_cache_ttl_days', 7)) * 86400;

        $cached = Cache::get($cacheKey);
        if (is_array($cached) && isset($cached['legs'])) {
            $cached['cached'] = true;

            return $cached;
        }

        $osrmResult = null;
        if ((bool) config('trip_planner.osrm_enabled', true)) {
            $osrmResult = $this->callOsrmPublic($normalized);
        }

        $result = $osrmResult ?? $this->computeTier1Fallback($normalized);
        $result['cached'] = false;
        $result['attribution'] = 'Routing by OSRM (Project OSRM)';

        // Cache OSRM 7 ngày; nếu fallback chỉ cache 15 phút để tự phục hồi khi OSRM online lại
        $storeTtl = $result['source'] === 'osrm' ? $ttlSeconds : 900;
        Cache::put($cacheKey, $result, $storeTtl);

        return $result;
    }

    /**
     * Tính lại tuyến đường & polyline cho toàn bộ các ngày trong một TripItinerary và lưu DB.
     */
    public function recalculateItinerary(TripItinerary $itinerary): TripItinerary
    {
        $items = $itinerary->items()->orderBy('day_number')->orderBy('sort_order')->orderBy('id')->get();
        $grouped = $items->groupBy('day_number');

        $totalKm = 0.0;
        $totalMinutes = 0;

        foreach ($grouped as $dayItems) {
            $ordered = $dayItems->values();
            if ($ordered->isEmpty()) {
                continue;
            }

            $coords = $ordered->map(fn ($item) => [
                'lat' => (float) $item->lat,
                'lng' => (float) $item->lng,
            ])->all();

            $route = $this->routeSequence($coords);
            $legs = $route['legs'] ?? [];

            foreach ($ordered as $idx => $item) {
                if ($idx === 0) {
                    $item->distance_from_prev_km = 0.0;
                    $item->travel_minutes_from_prev = 0;
                    $item->route_geometry = null;
                    $item->route_source = 'none';
                } else {
                    $leg = $legs[$idx - 1] ?? null;
                    $item->distance_from_prev_km = $leg ? (float) $leg['distance_km'] : 0.0;
                    $item->travel_minutes_from_prev = $leg ? (int) $leg['travel_minutes'] : 0;
                    $item->route_geometry = $leg ? $leg['geometry'] : null;
                    $item->route_source = $leg ? (string) $leg['source'] : 'haversine_fallback';
                }
                $item->save();
            }

            $totalKm += (float) ($route['total_distance_km'] ?? 0.0);
            $totalMinutes += (int) ($route['total_travel_minutes'] ?? 0);
        }

        $itinerary->total_distance_km = round($totalKm, 2);
        $itinerary->total_travel_minutes = $totalMinutes;
        $itinerary->save();

        return $itinerary->fresh(['items']);
    }

    /**
     * @param  array<int, array{lat: float, lng: float}>  $points
     * @return array<string, mixed>|null
     */
    private function callOsrmPublic(array $points): ?array
    {
        try {
            $this->respectOsrmThrottle();

            $coordStr = collect($points)
                ->map(fn ($p) => sprintf('%.5F,%.5F', $p['lng'], $p['lat']))
                ->implode(';');

            $baseUrl = rtrim((string) config('trip_planner.osrm_base_url', 'https://router.project-osrm.org'), '/');
            $url = "{$baseUrl}/route/v1/driving/{$coordStr}";

            $response = Http::timeout((int) config('trip_planner.osrm_timeout_seconds', 4))
                ->acceptJson()
                ->withHeaders(['User-Agent' => 'SocialTravelBooking-TripPlanner/1.0'])
                ->get($url, [
                    'overview' => 'full',
                    'geometries' => 'geojson',
                    'steps' => 'true',
                ]);

            if (! $response->successful()) {
                Log::warning('OSRM Public HTTP error '.$response->status());

                return null;
            }

            $data = $response->json();
            if (! is_array($data) || ($data['code'] ?? '') !== 'Ok' || empty($data['routes'][0])) {
                return null;
            }

            $route = $data['routes'][0];
            $rawLegs = $route['legs'] ?? [];
            $legs = [];

            foreach ($rawLegs as $idx => $leg) {
                $km = round(((float) ($leg['distance'] ?? 0)) / 1000.0, 2);
                $min = max(1, (int) round(((float) ($leg['duration'] ?? 0)) / 60.0));

                $legCoords = [];
                foreach (($leg['steps'] ?? []) as $step) {
                    $stepCoords = $step['geometry']['coordinates'] ?? [];
                    foreach ($stepCoords as $pt) {
                        if (is_array($pt) && count($pt) >= 2) {
                            $coord = [round((float) $pt[0], 5), round((float) $pt[1], 5)];
                            if (empty($legCoords) || end($legCoords) !== $coord) {
                                $legCoords[] = $coord;
                            }
                        }
                    }
                }

                if (count($legCoords) < 2 && isset($points[$idx], $points[$idx + 1])) {
                    $legCoords = [
                        [$points[$idx]['lng'], $points[$idx]['lat']],
                        [$points[$idx + 1]['lng'], $points[$idx + 1]['lat']],
                    ];
                }

                $legs[] = [
                    'distance_km' => $km,
                    'travel_minutes' => $min,
                    'geometry' => $legCoords,
                    'source' => 'osrm',
                ];
            }

            return [
                'legs' => $legs,
                'total_distance_km' => round(((float) ($route['distance'] ?? 0)) / 1000.0, 2),
                'total_travel_minutes' => max(1, (int) round(((float) ($route['duration'] ?? 0)) / 60.0)),
                'source' => 'osrm',
            ];
        } catch (\Throwable $e) {
            Log::warning('OSRM Public fallback triggered: '.$e->getMessage());

            return null;
        }
    }

    private function respectOsrmThrottle(): void
    {
        $minIntervalMs = max(0, (int) config('trip_planner.osrm_min_interval_ms', 1050));
        if ($minIntervalMs === 0) {
            return;
        }

        $key = 'trip:osrm:last_call_ms';
        $nowMs = (int) round(microtime(true) * 1000);
        $lastMs = (int) Cache::get($key, 0);
        $elapsed = $nowMs - $lastMs;

        if ($lastMs > 0 && $elapsed < $minIntervalMs && $elapsed >= 0) {
            $sleepUs = ($minIntervalMs - $elapsed) * 1000;
            if ($sleepUs > 0 && $sleepUs <= 1_500_000) {
                usleep($sleepUs);
            }
        }

        Cache::put($key, (int) round(microtime(true) * 1000), 60);
    }

    /**
     * @param  array<int, array{lat: float, lng: float}>  $points
     * @return array<string, mixed>
     */
    private function computeTier1Fallback(array $points): array
    {
        $factor = (float) config('trip_planner.tier1_road_factor', 1.32);
        $legs = [];
        $totalKm = 0.0;
        $totalMin = 0;

        for ($i = 0; $i < count($points) - 1; $i++) {
            $a = $points[$i];
            $b = $points[$i + 1];
            $rawKm = $this->haversineKm($a['lat'], $a['lng'], $b['lat'], $b['lng']);
            $km = round($rawKm * $factor, 2);

            if ($km <= 8.0) {
                $speedKmh = 24.0;
            } elseif ($km <= 30.0) {
                $speedKmh = 38.0;
            } else {
                $speedKmh = 52.0;
            }
            $min = $km > 0.05 ? max(3, (int) round(($km / $speedKmh) * 60.0)) : 0;

            $legs[] = [
                'distance_km' => $km,
                'travel_minutes' => $min,
                'geometry' => [
                    [$a['lng'], $a['lat']],
                    [$b['lng'], $b['lat']],
                ],
                'source' => 'haversine_fallback',
            ];
            $totalKm += $km;
            $totalMin += $min;
        }

        return [
            'legs' => $legs,
            'total_distance_km' => round($totalKm, 2),
            'total_travel_minutes' => $totalMin,
            'source' => 'haversine_fallback',
        ];
    }

    public function haversineKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = 6371.0;
        $p1 = deg2rad($lat1);
        $p2 = deg2rad($lat2);
        $dp = deg2rad($lat2 - $lat1);
        $dl = deg2rad($lng2 - $lng1);
        $a = sin($dp / 2) ** 2 + cos($p1) * cos($p2) * sin($dl / 2) ** 2;

        return 2.0 * $r * asin(min(1.0, sqrt($a)));
    }
}

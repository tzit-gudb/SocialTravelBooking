<?php

return [
    'osrm_base_url' => rtrim((string) env('OSRM_BASE_URL', 'https://router.project-osrm.org'), '/'),
    'osrm_enabled' => filter_var(env('OSRM_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
    'osrm_timeout_seconds' => (int) env('OSRM_TIMEOUT_SECONDS', 4),
    'osrm_min_interval_ms' => (int) env('OSRM_MIN_INTERVAL_MS', 1050),
    'osrm_cache_ttl_days' => (int) env('OSRM_CACHE_TTL_DAYS', 7),
    'tier1_road_factor' => (float) env('TRIP_TIER1_ROAD_FACTOR', 1.32),

    'map_style_url' => (string) env('MAP_STYLE_URL', 'https://tiles.openfreemap.org/styles/positron'),
    'map_attributions' => [
        'OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors',
        'Routing by OSRM (Project OSRM)',
    ],

    'geo_catalog_path' => (string) env(
        'TRIP_GEO_CATALOG_PATH',
        storage_path('app/private/vietnam_geo_catalog.json')
    ),
    'default_poi_jsonl_path' => (string) env(
        'TRIP_POI_JSONL_PATH',
        storage_path('app/private/trip_planner/vietnam_pois_enriched.jsonl')
    ),

    'categories' => [
        ['key' => 'food', 'label' => 'Ẩm thực', 'default_duration_min' => 75],
        ['key' => 'cafe', 'label' => 'Cafe & Trà', 'default_duration_min' => 60],
        ['key' => 'attraction', 'label' => 'Tham quan & Di tích', 'default_duration_min' => 90],
        ['key' => 'nature', 'label' => 'Thiên nhiên & Biển núi', 'default_duration_min' => 120],
        ['key' => 'entertainment', 'label' => 'Vui chơi giải trí', 'default_duration_min' => 150],
        ['key' => 'shopping_nightlife', 'label' => 'Chợ đêm & Mua sắm', 'default_duration_min' => 90],
        ['key' => 'stay', 'label' => 'Lưu trú', 'default_duration_min' => 60],
        ['key' => 'stb_service', 'label' => 'Dịch vụ STB (Đặt ngay)', 'default_duration_min' => 120],
    ],

    'vibe_tags' => [
        ['key' => 'food_local', 'label' => 'Ẩm thực đặc sản'],
        ['key' => 'cafe_chill', 'label' => 'Cafe chill view đẹp'],
        ['key' => 'beach_island', 'label' => 'Biển đảo'],
        ['key' => 'mountain_cloud', 'label' => 'Núi rừng săn mây'],
        ['key' => 'culture_history', 'label' => 'Văn hóa di tích'],
        ['key' => 'theme_park_fun', 'label' => 'Khu vui chơi'],
        ['key' => 'nightlife_market', 'label' => 'Chợ đêm & Giải trí tối'],
        ['key' => 'shopping_souvenir', 'label' => 'Mua sắm đặc sản'],
        ['key' => 'luxury_resort', 'label' => 'Nghỉ dưỡng cao cấp'],
        ['key' => 'budget_backpack', 'label' => 'Tiết kiệm / Phượt'],
        ['key' => 'family_kid_friendly', 'label' => 'Gia đình & Trẻ nhỏ'],
        ['key' => 'photo_checkin', 'label' => 'Check-in sống ảo'],
    ],

    'avoid_tags' => [
        ['key' => 'avoid_crowd', 'label' => 'Tránh đông đúc'],
        ['key' => 'avoid_far_travel', 'label' => 'Tránh đi xa'],
        ['key' => 'avoid_expensive', 'label' => 'Tránh đắt đỏ'],
        ['key' => 'avoid_beach', 'label' => 'Không đi biển'],
        ['key' => 'avoid_mountain', 'label' => 'Không leo núi'],
        ['key' => 'avoid_nightlife', 'label' => 'Tránh bar / ồn ào đêm'],
    ],
];

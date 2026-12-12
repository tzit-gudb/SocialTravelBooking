<?php

return [
    'enabled' => filter_var(env('AI_SERVICE_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
    'base_url' => rtrim((string) env('AI_SERVICE_URL', 'http://127.0.0.1:8001'), '/'),
    'timeout' => (int) env('AI_SERVICE_TIMEOUT', 15),
    'summary_gemini_enabled' => filter_var(env('AI_ASPECT_SUMMARY_GEMINI_ENABLED', false), FILTER_VALIDATE_BOOLEAN),

    // Unified 6 aspects trained in the 4A Hybrid Production ABSA model
    'unified_aspects' => [
        'FACILITIES_QUALITY',
        'SERVICE',
        'LOCATION',
        'PRICES',
        'FOOD_EXPERIENCE',
        'GENERAL',
    ],

    // Optional aspect input keys exposed to users (GENERAL is always the main review box)
    'optional_aspects' => [
        'FACILITIES_QUALITY',
        'SERVICE',
        'LOCATION',
        'PRICES',
        'FOOD_EXPERIENCE',
    ],

    // Service-type specific aspect configuration: allowed aspects, Vietnamese UI labels, and context prefixes for ABSA
    'service_type_aspects' => [
        'hotel' => [
            'FACILITIES_QUALITY' => [
                'label' => 'Cơ sở vật chất & Phòng',
                'prefix' => 'Về cơ sở vật chất và phòng ốc',
            ],
            'SERVICE' => [
                'label' => 'Phục vụ',
                'prefix' => 'Về nhân viên và phục vụ',
            ],
            'LOCATION' => [
                'label' => 'Vị trí',
                'prefix' => 'Về vị trí khách sạn',
            ],
            'PRICES' => [
                'label' => 'Giá cả',
                'prefix' => 'Về giá cả',
            ],
            'FOOD_EXPERIENCE' => [
                'label' => 'Ẩm thực & Ăn sáng',
                'prefix' => 'Về ẩm thực và bữa sáng',
            ],
            'GENERAL' => [
                'label' => 'Đánh giá chung',
                'prefix' => '',
            ],
        ],
        'homestay' => [
            'FACILITIES_QUALITY' => [
                'label' => 'Không gian & Tiện nghi',
                'prefix' => 'Về không gian và tiện nghi homestay',
            ],
            'SERVICE' => [
                'label' => 'Chủ nhà & Phục vụ',
                'prefix' => 'Về chủ nhà và phục vụ',
            ],
            'LOCATION' => [
                'label' => 'Vị trí & View',
                'prefix' => 'Về vị trí và view',
            ],
            'PRICES' => [
                'label' => 'Giá cả',
                'prefix' => 'Về giá cả',
            ],
            'FOOD_EXPERIENCE' => [
                'label' => 'Ẩm thực & Tiện ích bếp',
                'prefix' => 'Về ẩm thực và tiện ích bếp',
            ],
            'GENERAL' => [
                'label' => 'Đánh giá chung',
                'prefix' => '',
            ],
        ],
        'tour' => [
            'FACILITIES_QUALITY' => [
                'label' => 'Phương tiện & Tổ chức',
                'prefix' => 'Về phương tiện và tổ chức tour',
            ],
            'SERVICE' => [
                'label' => 'Hướng dẫn viên & Phục vụ',
                'prefix' => 'Về hướng dẫn viên và phục vụ',
            ],
            'LOCATION' => [
                'label' => 'Điểm đến & Lịch trình',
                'prefix' => 'Về điểm đến và lịch trình',
            ],
            'PRICES' => [
                'label' => 'Giá cả',
                'prefix' => 'Về giá tour',
            ],
            'FOOD_EXPERIENCE' => [
                'label' => 'Ẩm thực & Trải nghiệm',
                'prefix' => 'Về ẩm thực và hoạt động trải nghiệm',
            ],
            'GENERAL' => [
                'label' => 'Đánh giá chung',
                'prefix' => '',
            ],
        ],
        'vehicle' => [
            'FACILITIES_QUALITY' => [
                'label' => 'Chất lượng xe',
                'prefix' => 'Về chất lượng xe',
            ],
            'SERVICE' => [
                'label' => 'Thái độ & Thủ tục',
                'prefix' => 'Về thái độ và thủ tục giao nhận xe',
            ],
            'LOCATION' => [
                'label' => 'Điểm giao/nhận xe',
                'prefix' => 'Về điểm giao nhận xe',
            ],
            'PRICES' => [
                'label' => 'Giá thuê',
                'prefix' => 'Về giá thuê xe',
            ],
            'GENERAL' => [
                'label' => 'Đánh giá chung',
                'prefix' => '',
            ],
        ],
    ],
];

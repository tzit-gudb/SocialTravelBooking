<?php

namespace App\Services;

use App\Events\AiProgressUpdated;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class AiTourItineraryService
{
    public function __construct(
        private readonly GeminiClientService $geminiClient
    ) {}

    /**
     * Stateless 1-shot Structured Output generator matching `service_schedules`.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function generate(array $input, ?int $userId = null, ?string $requestId = null): array
    {
        $days = max(1, min(14, (int) ($input['days'] ?? 2)));
        $tourName = trim((string) ($input['tour_name'] ?? ''));
        $locationName = trim((string) ($input['location_name'] ?? ''));
        $departurePoint = trim((string) ($input['departure_point'] ?? ''));
        $desiredStops = trim((string) ($input['desired_stops'] ?? ''));
        $targetAudience = trim((string) ($input['target_audience'] ?? 'Nhóm bạn / Gia đình'));
        $pace = trim((string) ($input['pace'] ?? 'balanced'));
        $notes = trim((string) ($input['notes'] ?? ''));
        $forceRefresh = filter_var($input['force_refresh'] ?? false, FILTER_VALIDATE_BOOLEAN);

        $correlationId = trim((string) ($requestId ?: Str::uuid()->toString()));
        $progressStep = 0;
        $emitProgress = function (string $stage, string $label, ?string $detail = null) use ($userId, $correlationId, &$progressStep): void {
            if (! $userId) {
                return;
            }
            $progressStep++;
            try {
                AiProgressUpdated::dispatch($userId, 'tour_itinerary', $correlationId, $stage, $label, $detail, $progressStep);
            } catch (\Throwable $e) {
                Log::warning('Không thể phát AiProgressUpdated (tour_itinerary): '.$e->getMessage());
            }
        };

        $emitProgress('analyzing', "Đang phân tích điểm đến {$locationName} cho lịch trình {$days} ngày...");

        $cacheKey = 'stb:ai:tour_itinerary:'.md5(json_encode([
            $days,
            mb_strtolower($tourName),
            mb_strtolower($locationName),
            mb_strtolower($departurePoint),
            mb_strtolower($desiredStops),
            mb_strtolower($targetAudience),
            $pace,
            mb_strtolower($notes),
        ]));

        if (! $forceRefresh && Cache::has($cacheKey)) {
            $cached = Cache::get($cacheKey);
            if (is_array($cached)) {
                $cached['from_cache'] = true;
                $cached['request_id'] = $correlationId;
                $emitProgress('completed', 'Đã nạp nhanh lịch trình từ bộ nhớ đệm');

                return $cached;
            }
        }

        $paceLabel = match ($pace) {
            'relaxed' => 'Nhẹ nhàng, nghỉ dưỡng, nhiều thời gian tự do',
            'packed' => 'Khám phá dày đặc, tối đa điểm tham quan nổi bật',
            default => 'Cân bằng giữa tham quan, ẩm thực địa phương và nghỉ ngơi',
        };

        $systemInstruction = <<<'PROMPT'
Bạn là chuyên gia thiết kế lịch trình tour du lịch chuyên nghiệp tại Việt Nam cho các nhà cung cấp lữ hành trên Social Travel Booking.
Yêu cầu:
- Tạo lịch trình chi tiết, thực tế về khoảng cách di chuyển, khung giờ hợp lý (Sáng / Trưa / Chiều / Tối).
- Mỗi ngày có 3 đến 5 hoạt động/điểm dừng chân cụ thể với mốc giờ rõ ràng (VD: "08:00 - 09:30").
- Ngôn ngữ tiếng Việt chuyên nghiệp, hấp dẫn để hiển thị trực tiếp cho du khách xem trước khi đặt tour.
- Trả về đúng JSON schema được yêu cầu.
PROMPT;

        $promptLines = [
            "Hãy lập lịch trình tour chi tiết đúng {$days} ngày.",
            $tourName !== '' ? "- Tên tour dự kiến: {$tourName}" : null,
            $locationName !== '' ? "- Điểm đến chính: {$locationName}" : null,
            $departurePoint !== '' ? "- Điểm khởi hành / đón khách: {$departurePoint}" : null,
            $desiredStops !== '' ? "- Các điểm dừng chân mong muốn đưa vào: {$desiredStops}" : null,
            "- Đối tượng khách mục tiêu: {$targetAudience}",
            "- Nhịp độ lịch trình: {$paceLabel}",
            $notes !== '' ? "- Lưu ý đặc biệt từ nhà cung cấp: {$notes}" : null,
        ];

        $userPrompt = implode("\n", array_values(array_filter($promptLines)));

        $emitProgress('composing', 'Đang thiết kế khung giờ, điểm dừng và hoạt động từng ngày...', "Nhịp độ: {$paceLabel}");

        $result = $this->geminiClient->generateStructuredJson(
            systemInstruction: $systemInstruction,
            userPrompt: $userPrompt,
            responseSchema: $this->getResponseSchema(),
            maxOutputTokens: min(8192, max(3072, $days * 650)),
            temperature: 0.55
        );

        $emitProgress('hydrating', 'Đang chuẩn hóa lịch trình khớp biểu mẫu dịch vụ...');

        $schedules = $this->normalizeSchedules($result['json']['schedules'] ?? [], $days);

        $payload = [
            'request_id' => $correlationId,
            'schedules' => $schedules,
            'from_cache' => false,
            'telemetry' => [
                'prompt_tokens' => $result['prompt_tokens'],
                'completion_tokens' => $result['completion_tokens'],
                'total_tokens' => $result['prompt_tokens'] + $result['completion_tokens'],
                'latency_ms' => $result['latency_ms'],
            ],
        ];

        Cache::put($cacheKey, $payload, now()->addMinutes(10));
        $emitProgress('completed', "Đã hoàn tất bản xem trước {$days} ngày");

        return $payload;
    }

    /**
     * @return array<string, mixed>
     */
    private function getResponseSchema(): array
    {
        return [
            'type' => 'OBJECT',
            'properties' => [
                'schedules' => [
                    'type' => 'ARRAY',
                    'items' => [
                        'type' => 'OBJECT',
                        'properties' => [
                            'day_number' => ['type' => 'INTEGER'],
                            'title' => ['type' => 'STRING'],
                            'description' => ['type' => 'STRING'],
                            'activities' => [
                                'type' => 'ARRAY',
                                'items' => [
                                    'type' => 'OBJECT',
                                    'properties' => [
                                        'time' => ['type' => 'STRING'],
                                        'stop_name' => ['type' => 'STRING'],
                                        'description' => ['type' => 'STRING'],
                                    ],
                                    'required' => ['time', 'stop_name', 'description'],
                                ],
                            ],
                        ],
                        'required' => ['day_number', 'title', 'description', 'activities'],
                    ],
                ],
            ],
            'required' => ['schedules'],
        ];
    }

    /**
     * Normalize Gemini schedules into both structured preview objects and `string[]`
     * compatible with `StoreServiceRequest` (`schedules.*.activities.*` max:500).
     *
     * @param  array<int, mixed>  $rawSchedules
     * @return array<int, array<string, mixed>>
     */
    private function normalizeSchedules(array $rawSchedules, int $expectedDays): array
    {
        $normalized = [];

        foreach (array_slice($rawSchedules, 0, $expectedDays) as $index => $day) {
            if (! is_array($day)) {
                continue;
            }

            $structuredActivities = [];
            $stringActivities = [];

            foreach ($day['activities'] ?? [] as $act) {
                if (is_string($act) && trim($act) !== '') {
                    $clean = mb_substr(trim($act), 0, 480);
                    $stringActivities[] = $clean;
                    $structuredActivities[] = [
                        'time' => '',
                        'stop_name' => $clean,
                        'description' => '',
                    ];

                    continue;
                }

                if (! is_array($act)) {
                    continue;
                }

                $time = trim((string) ($act['time'] ?? ''));
                $stop = trim((string) ($act['stop_name'] ?? ''));
                $desc = trim((string) ($act['description'] ?? ''));

                if ($stop === '' && $desc === '') {
                    continue;
                }

                $structuredActivities[] = [
                    'time' => $time,
                    'stop_name' => $stop,
                    'description' => $desc,
                ];

                $line = $time !== '' ? "{$time} — {$stop}" : $stop;
                if ($desc !== '') {
                    $line .= ": {$desc}";
                }
                $stringActivities[] = mb_substr(trim($line), 0, 480);
            }

            $normalized[] = [
                'day_number' => $index + 1,
                'title' => mb_substr(trim((string) ($day['title'] ?? 'Hành trình ngày '.($index + 1))), 0, 240),
                'description' => trim((string) ($day['description'] ?? '')),
                'activities' => $stringActivities,
                'activities_structured' => $structuredActivities,
            ];
        }

        return $normalized;
    }
}

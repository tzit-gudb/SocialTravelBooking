<?php

namespace App\Services;

use App\Enums\ProviderStatus;
use App\Enums\ServiceStatus;
use App\Events\AiProgressUpdated;
use App\Models\AiChatMessage;
use App\Models\AiChatSession;
use App\Models\Service;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class AiTripPlannerService
{
    private const SLIDING_WINDOW_MESSAGES = 6;

    public function __construct(
        private readonly GeminiClientService $geminiClient,
        private readonly AiTripPlannerTools $tools
    ) {}

    /**
     * Run one conversational Trip Planner turn using Hybrid Memory + DB Function Calling + Server Hydration.
     *
     * @return array<string, mixed>
     */
    public function chat(User $user, string $message, ?int $sessionId = null, ?string $requestId = null): array
    {
        $cleanMessage = trim($message);
        $correlationId = trim((string) ($requestId ?: Str::uuid()->toString()));
        $progressStep = 0;

        $emitProgress = function (string $stage, string $label, ?string $detail = null, ?int $activeSessionId = null) use ($user, $correlationId, &$progressStep): void {
            $progressStep++;
            try {
                AiProgressUpdated::dispatch(
                    (int) $user->id,
                    'trip_planner',
                    $correlationId,
                    $stage,
                    $label,
                    $detail,
                    $progressStep,
                    $activeSessionId
                );
            } catch (\Throwable $e) {
                Log::warning('Không thể phát AiProgressUpdated (trip_planner): '.$e->getMessage());
            }
        };

        $session = $sessionId
            ? AiChatSession::query()->where('user_id', $user->id)->findOrFail($sessionId)
            : AiChatSession::create([
                'user_id' => $user->id,
                'title' => Str::limit($cleanMessage, 70),
                'trip_state' => [],
                'last_message_at' => now(),
            ]);

        $emitProgress('analyzing', 'Đang phân tích yêu cầu...', null, $session->id);

        // Load only the last N messages (Sliding Window — never raw tool dumps)
        $recentMessages = AiChatMessage::query()
            ->where('session_id', $session->id)
            ->orderByDesc('id')
            ->limit(self::SLIDING_WINDOW_MESSAGES)
            ->get(['id', 'role', 'content'])
            ->reverse()
            ->values();

        $contents = [];
        foreach ($recentMessages as $msg) {
            $contents[] = [
                'role' => $msg->role === 'assistant' ? 'model' : 'user',
                'parts' => [['text' => $msg->content]],
            ];
        }
        $contents[] = [
            'role' => 'user',
            'parts' => [['text' => $cleanMessage]],
        ];

        $systemInstruction = $this->buildSystemInstruction($session->trip_state ?? []);

        $aiResult = $this->geminiClient->generateWithTools(
            systemInstruction: $systemInstruction,
            contents: $contents,
            functionDeclarations: $this->tools->getFunctionDeclarations(),
            toolExecutor: fn (string $fn, array $args) => $this->tools->execute($fn, $args),
            maxRounds: 3,
            maxOutputTokens: 3072,
            finalResponseSchema: $this->getResponseSchema(),
            onProgress: function (string $phase, array $meta) use ($emitProgress, $session): void {
                if ($phase === 'tool_start') {
                    [$label, $detail] = $this->describeToolStart(
                        (string) ($meta['tool'] ?? ''),
                        is_array($meta['args'] ?? null) ? $meta['args'] : []
                    );
                    $emitProgress('searching', $label, $detail, $session->id);
                } elseif ($phase === 'tool_done') {
                    $count = $meta['result_count'] ?? null;
                    if (is_int($count) && ($meta['tool'] ?? '') === 'search_services') {
                        $loc = trim((string) ($meta['args']['location'] ?? ''));
                        $locText = $loc !== '' ? " tại {$loc}" : '';
                        $label = $count > 0
                            ? "Đã tìm thấy {$count} dịch vụ khả dụng{$locText}"
                            : "Chưa có dịch vụ khớp trực tiếp{$locText}, đang mở rộng gợi ý...";
                        $emitProgress('searching', $label, null, $session->id);
                    }
                } elseif ($phase === 'formatting') {
                    $emitProgress('composing', 'Đang lập lịch trình từng ngày và dự trù chi phí...', null, $session->id);
                }
            }
        );

        $emitProgress('hydrating', 'Đang đối chiếu giá thật và thông tin đặt chỗ từ hệ thống...', null, $session->id);

        $structured = is_array($aiResult['json']) ? $aiResult['json'] : $this->buildFallbackStructured($aiResult['text'], $session->trip_state ?? []);

        // Collect all referenced service IDs and hydrate real, active DB records (anti-hallucination)
        $candidateIds = $this->extractReferencedServiceIds($structured);
        $hydratedServices = $this->hydrateRealServices($candidateIds);
        $validIdSet = array_flip(array_column($hydratedServices, 'id'));

        $structured = $this->pruneHallucinatedServiceIds($structured, $validIdSet);
        $nextTripState = $this->mergeTripState($session->trip_state ?? [], $structured['trip_state'] ?? [], array_keys($validIdSet));
        $structured['trip_state'] = $nextTripState;

        $replyText = trim((string) ($structured['reply'] ?? $aiResult['text']));
        if ($replyText === '') {
            $replyText = 'Mình đã tổng hợp gợi ý lịch trình dựa trên các dịch vụ hiện có trên hệ thống.';
        }

        $nextTitle = trim((string) ($structured['session_title'] ?? ''));
        if ($nextTitle === '') {
            $nextTitle = $session->title ?: Str::limit($cleanMessage, 70);
        }

        // Persist user message + assistant message with token telemetry
        AiChatMessage::create([
            'session_id' => $session->id,
            'role' => 'user',
            'content' => $cleanMessage,
        ]);

        $assistantMsg = AiChatMessage::create([
            'session_id' => $session->id,
            'role' => 'assistant',
            'content' => $replyText,
            'structured_payload' => [
                'itinerary' => $structured['itinerary'] ?? [],
                'budget_breakdown' => $structured['budget_breakdown'] ?? [],
                'recommended_service_ids' => array_values(array_keys($validIdSet)),
                'tool_trace' => $aiResult['tool_trace'],
            ],
            'prompt_tokens' => $aiResult['prompt_tokens'],
            'completion_tokens' => $aiResult['completion_tokens'],
            'tool_calls_count' => $aiResult['tool_calls_count'],
            'latency_ms' => $aiResult['latency_ms'],
        ]);

        $session->update([
            'title' => Str::limit($nextTitle, 150),
            'trip_state' => $nextTripState,
            'last_message_at' => now(),
        ]);

        $emitProgress('completed', 'Đã hoàn tất gợi ý lịch trình', null, $session->id);

        return [
            'request_id' => $correlationId,
            'session' => [
                'id' => $session->id,
                'title' => $session->title,
                'trip_state' => $nextTripState,
                'last_message_at' => $session->last_message_at?->toIso8601String(),
            ],
            'message' => [
                'id' => $assistantMsg->id,
                'role' => 'assistant',
                'content' => $replyText,
                'itinerary' => $structured['itinerary'] ?? [],
                'budget_breakdown' => $structured['budget_breakdown'] ?? [],
                'recommended_services' => $hydratedServices,
                'created_at' => $assistantMsg->created_at?->toIso8601String(),
            ],
            'telemetry' => [
                'prompt_tokens' => $aiResult['prompt_tokens'],
                'completion_tokens' => $aiResult['completion_tokens'],
                'total_tokens' => $aiResult['prompt_tokens'] + $aiResult['completion_tokens'],
                'tool_calls_count' => $aiResult['tool_calls_count'],
                'latency_ms' => $aiResult['latency_ms'],
            ],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSessions(User $user): array
    {
        return AiChatSession::query()
            ->where('user_id', $user->id)
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->limit(20)
            ->get(['id', 'title', 'trip_state', 'last_message_at', 'created_at'])
            ->map(fn (AiChatSession $s) => [
                'id' => $s->id,
                'title' => $s->title,
                'trip_state' => $s->trip_state ?? [],
                'last_message_at' => $s->last_message_at?->toIso8601String() ?? $s->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function getSessionDetail(User $user, int $sessionId): array
    {
        $session = AiChatSession::query()
            ->where('user_id', $user->id)
            ->findOrFail($sessionId);

        $messages = AiChatMessage::query()
            ->where('session_id', $session->id)
            ->orderBy('id')
            ->get();

        // Batch-hydrate all referenced service IDs across the whole session in 1 DB query (zero N+1)
        $allServiceIds = [];
        foreach ($messages as $msg) {
            $ids = data_get($msg->structured_payload, 'recommended_service_ids', []);
            if (is_array($ids)) {
                foreach ($ids as $id) {
                    if (is_numeric($id)) {
                        $allServiceIds[] = (int) $id;
                    }
                }
            }
        }
        $hydratedMap = collect($this->hydrateRealServices(array_values(array_unique($allServiceIds))))
            ->keyBy('id');

        return [
            'session' => [
                'id' => $session->id,
                'title' => $session->title,
                'trip_state' => $session->trip_state ?? [],
                'last_message_at' => $session->last_message_at?->toIso8601String(),
            ],
            'messages' => $messages->map(function (AiChatMessage $msg) use ($hydratedMap) {
                $payload = is_array($msg->structured_payload) ? $msg->structured_payload : [];
                $ids = is_array($payload['recommended_service_ids'] ?? null) ? $payload['recommended_service_ids'] : [];
                $services = [];
                foreach ($ids as $id) {
                    if ($hydratedMap->has((int) $id)) {
                        $services[] = $hydratedMap->get((int) $id);
                    }
                }

                return [
                    'id' => $msg->id,
                    'role' => $msg->role,
                    'content' => $msg->content,
                    'itinerary' => $payload['itinerary'] ?? [],
                    'budget_breakdown' => $payload['budget_breakdown'] ?? [],
                    'recommended_services' => $services,
                    'created_at' => $msg->created_at?->toIso8601String(),
                ];
            })->values()->all(),
        ];
    }

    public function deleteSession(User $user, int $sessionId): void
    {
        $session = AiChatSession::query()
            ->where('user_id', $user->id)
            ->findOrFail($sessionId);

        $session->delete();
    }

    /**
     * @param  array<string, mixed>  $tripState
     */
    private function buildSystemInstruction(array $tripState): string
    {
        $today = now()->format('Y-m-d');
        $stateJson = ! empty($tripState)
            ? json_encode($tripState, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
            : '{}';

        return <<<PROMPT
Bạn là trợ lý lập kế hoạch du lịch của nền tảng Social Travel Booking (Việt Nam). Hôm nay là {$today}.
Trạng thái chuyến đi hiện tại của khách (trip_state): {$stateJson}.

Quy tắc bắt buộc:
1. BẤT KỲ KHI NÀO khách hỏi gợi ý chuyến đi, khách sạn, homestay, tour, thuê xe hay khuyến mãi, BẮT BUỘC gọi tool `search_services` (có thể gọi nhiều lệnh song song cho hotel/homestay/tour/vehicle) hoặc `get_active_promotions` / `get_locations` TRƯỚC KHI trả lời.
2. TUYỆT ĐỐI KHÔNG tự bịa tên dịch vụ, giá tiền hay `service_id`. Mọi dịch vụ gợi ý PHẢI lấy chính xác `id`, tên và giá từ kết quả tool trả về. Nếu điểm đến chưa có dịch vụ, hãy gọi `get_locations` và thông báo rõ.
3. Trả lời bằng tiếng Việt tự nhiên, thực tế, tính dự trù chi phí khớp ngân sách của khách.
PROMPT;
    }

    /**
     * @return array<string, mixed>
     */
    private function getResponseSchema(): array
    {
        return [
            'type' => 'OBJECT',
            'properties' => [
                'session_title' => ['type' => 'STRING'],
                'reply' => ['type' => 'STRING'],
                'trip_state' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'destination' => ['type' => 'STRING'],
                        'days' => ['type' => 'INTEGER'],
                        'guests' => ['type' => 'INTEGER'],
                        'budget_vnd' => ['type' => 'NUMBER'],
                        'allow_pets' => ['type' => 'BOOLEAN'],
                        'start_date' => ['type' => 'STRING'],
                        'end_date' => ['type' => 'STRING'],
                        'notes' => ['type' => 'STRING'],
                    ],
                ],
                'itinerary' => [
                    'type' => 'ARRAY',
                    'items' => [
                        'type' => 'OBJECT',
                        'properties' => [
                            'day' => ['type' => 'INTEGER'],
                            'title' => ['type' => 'STRING'],
                            'items' => [
                                'type' => 'ARRAY',
                                'items' => [
                                    'type' => 'OBJECT',
                                    'properties' => [
                                        'time' => ['type' => 'STRING'],
                                        'title' => ['type' => 'STRING'],
                                        'detail' => ['type' => 'STRING'],
                                        'service_id' => ['type' => 'INTEGER'],
                                    ],
                                    'required' => ['time', 'title', 'detail'],
                                ],
                            ],
                        ],
                        'required' => ['day', 'title', 'items'],
                    ],
                ],
                'budget_breakdown' => [
                    'type' => 'ARRAY',
                    'items' => [
                        'type' => 'OBJECT',
                        'properties' => [
                            'label' => ['type' => 'STRING'],
                            'amount_vnd' => ['type' => 'NUMBER'],
                        ],
                        'required' => ['label', 'amount_vnd'],
                    ],
                ],
                'recommended_service_ids' => [
                    'type' => 'ARRAY',
                    'items' => ['type' => 'INTEGER'],
                ],
            ],
            'required' => ['reply', 'itinerary', 'budget_breakdown', 'recommended_service_ids'],
        ];
    }

    /**
     * @param  array<string, mixed>  $structured
     * @return array<int, int>
     */
    private function extractReferencedServiceIds(array $structured): array
    {
        $ids = [];

        foreach ($structured['recommended_service_ids'] ?? [] as $id) {
            if (is_numeric($id) && (int) $id > 0) {
                $ids[] = (int) $id;
            }
        }

        foreach ($structured['itinerary'] ?? [] as $day) {
            foreach ($day['items'] ?? [] as $item) {
                $sid = $item['service_id'] ?? null;
                if (is_numeric($sid) && (int) $sid > 0) {
                    $ids[] = (int) $sid;
                }
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * Hydrate full real service cards from PostgreSQL so Mobile renders real cover photos, prices & links.
     *
     * @param  array<int, int>  $serviceIds
     * @return array<int, array<string, mixed>>
     */
    private function hydrateRealServices(array $serviceIds): array
    {
        if (empty($serviceIds)) {
            return [];
        }

        $services = Service::query()
            ->whereIn('id', $serviceIds)
            ->where('status', ServiceStatus::Active->value)
            ->whereHas('provider', fn ($p) => $p->where('status', ProviderStatus::Approved->value))
            ->with([
                'location:id,name',
                'provider:id,business_name',
                'coverMedia:id,service_id,url,is_cover,sort_order',
                'promotions' => fn ($p) => $p->where('is_active', true)->with('holidayCampaign:id,status,starts_at,ends_at,discount_type,discount_value,max_discount'),
            ])
            ->withCount('reviews')
            ->get([
                'id',
                'name',
                'slug',
                'type',
                'location_id',
                'provider_id',
                'address',
                'base_price',
                'rating_avg',
                'total_bookings',
            ])
            ->keyBy('id');

        $ordered = [];
        foreach ($serviceIds as $id) {
            /** @var Service|null $svc */
            $svc = $services->get($id);
            if (! $svc) {
                continue;
            }

            $basePrice = (float) $svc->base_price;
            $finalPrice = $basePrice;
            $now = now();

            foreach ($svc->promotions as $promo) {
                $c = $promo->holidayCampaign;
                if (! $c || $c->status !== 'active') {
                    continue;
                }
                if (($c->starts_at && $c->starts_at->isFuture()) || ($c->ends_at && $c->ends_at->isPast())) {
                    continue;
                }
                $dType = (string) ($promo->discount_type ?: $c->discount_type ?: 'percent');
                $dVal = (float) ($promo->discount_value ?? $c->discount_value ?? 0);
                $disc = $dType === 'percent' ? ($basePrice * $dVal / 100) : $dVal;
                if ($c->max_discount && $disc > (float) $c->max_discount) {
                    $disc = (float) $c->max_discount;
                }
                $finalPrice = min($finalPrice, max(0.0, $basePrice - $disc));
            }

            $discountPercent = $basePrice > 0 && $finalPrice < $basePrice
                ? (int) round((($basePrice - $finalPrice) / $basePrice) * 100)
                : 0;

            $ordered[] = [
                'id' => (int) $svc->id,
                'name' => $svc->name,
                'slug' => $svc->slug,
                'type' => $svc->type,
                'location_name' => $svc->location?->name,
                'provider_name' => $svc->provider?->business_name,
                'address' => $svc->address,
                'base_price' => (float) $basePrice,
                'final_price' => (float) round($finalPrice),
                'discount_percent' => $discountPercent,
                'rating_avg' => round((float) ($svc->rating_avg ?? 0), 1),
                'total_reviews' => (int) ($svc->reviews_count ?? 0),
                'cover_url' => $svc->coverMedia?->url,
            ];
        }

        return $ordered;
    }

    /**
     * Remove any service IDs that do not exist as active records in PostgreSQL.
     *
     * @param  array<string, mixed>  $structured
     * @param  array<int, int>  $validIdSet
     * @return array<string, mixed>
     */
    private function pruneHallucinatedServiceIds(array $structured, array $validIdSet): array
    {
        if (is_array($structured['recommended_service_ids'] ?? null)) {
            $structured['recommended_service_ids'] = array_values(array_filter(
                array_map('intval', $structured['recommended_service_ids']),
                fn (int $id) => isset($validIdSet[$id])
            ));
        }

        if (is_array($structured['itinerary'] ?? null)) {
            foreach ($structured['itinerary'] as $dayIdx => $day) {
                if (! is_array($day['items'] ?? null)) {
                    continue;
                }
                foreach ($day['items'] as $itemIdx => $item) {
                    $sid = isset($item['service_id']) ? (int) $item['service_id'] : 0;
                    if ($sid <= 0 || ! isset($validIdSet[$sid])) {
                        unset($structured['itinerary'][$dayIdx]['items'][$itemIdx]['service_id']);
                    } else {
                        $structured['itinerary'][$dayIdx]['items'][$itemIdx]['service_id'] = $sid;
                    }
                }
            }
        }

        return $structured;
    }

    /**
     * @param  array<string, mixed>  $previous
     * @param  array<string, mixed>  $incoming
     * @param  array<int, int>  $validServiceIds
     * @return array<string, mixed>
     */
    private function mergeTripState(array $previous, array $incoming, array $validServiceIds): array
    {
        $merged = $previous;

        foreach (['destination', 'days', 'guests', 'budget_vnd', 'allow_pets', 'start_date', 'end_date', 'notes'] as $key) {
            if (! array_key_exists($key, $incoming)) {
                continue;
            }
            $val = $incoming[$key];
            if ($val === '' || $val === null || (is_numeric($val) && (float) $val === 0.0 && $key !== 'allow_pets')) {
                continue;
            }
            $merged[$key] = $val;
        }

        if (! empty($validServiceIds)) {
            $merged['selected_service_ids'] = array_values(array_slice($validServiceIds, 0, 8));
        }

        return $merged;
    }

    /**
     * Format a human-friendly Vietnamese live progress label for a Gemini tool call.
     *
     * @param  array<string, mixed>  $args
     * @return array{0: string, 1: ?string}
     */
    private function describeToolStart(string $tool, array $args): array
    {
        if ($tool === 'get_locations') {
            return ['Đang kiểm tra các điểm đến đang mở bán trên hệ thống...', null];
        }

        if ($tool === 'get_active_promotions') {
            $loc = trim((string) ($args['location'] ?? ''));

            return [
                $loc !== '' ? "Đang tìm ưu đãi đang áp dụng tại {$loc}..." : 'Đang kiểm tra các chương trình khuyến mãi đang mở...',
                null,
            ];
        }

        if ($tool === 'get_service_detail') {
            return ['Đang xem chi tiết hạng phòng và chính sách dịch vụ...', null];
        }

        if ($tool === 'search_services') {
            $typeLabel = match ((string) ($args['type'] ?? '')) {
                'hotel' => 'khách sạn',
                'homestay' => 'homestay',
                'tour' => 'tour trải nghiệm',
                'vehicle' => 'phương tiện di chuyển',
                default => 'dịch vụ du lịch',
            };
            $loc = trim((string) ($args['location'] ?? ''));
            $locPart = $loc !== '' ? " tại {$loc}" : '';

            $filters = [];
            if (isset($args['max_price']) && is_numeric($args['max_price']) && (float) $args['max_price'] > 0) {
                $filters[] = 'dưới '.number_format((float) $args['max_price'], 0, ',', '.').' đ';
            }
            if (! empty($args['allow_pets'])) {
                $filters[] = 'cho phép thú cưng';
            }
            if (! empty($args['start_date'])) {
                $filters[] = 'ngày '.$args['start_date'];
            }

            return [
                "Đang tra cứu {$typeLabel}{$locPart}...",
                ! empty($filters) ? 'Bộ lọc: '.implode(' · ', $filters) : null,
            ];
        }

        return ['Đang tra cứu dữ liệu hệ thống...', null];
    }

    /**
     * @param  array<string, mixed>  $previousState
     * @return array<string, mixed>
     */
    private function buildFallbackStructured(string $rawText, array $previousState): array
    {
        return [
            'reply' => $rawText,
            'trip_state' => $previousState,
            'itinerary' => [],
            'budget_breakdown' => [],
            'recommended_service_ids' => [],
        ];
    }
}

<?php

namespace App\Services;

use Closure;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class GeminiClientService
{
    /**
     * Execute a multi-turn Gemini generation with Function Calling tools.
     * Supports automatic model failover and enforces a hard loop cap.
     *
     * @param  array<int, array<string, mixed>>  $contents
     * @param  array<int, array<string, mixed>>  $functionDeclarations
     * @param  Closure(string, array<string, mixed>): array<string, mixed>  $toolExecutor
     * @param  array<string, mixed>|null  $finalResponseSchema
     * @return array{
     *     text: string,
     *     json: array<string, mixed>|null,
     *     model_used: string,
     *     prompt_tokens: int,
     *     completion_tokens: int,
     *     tool_calls_count: int,
     *     tool_trace: array<int, array<string, mixed>>,
     *     latency_ms: int
     * }
     */
    public function generateWithTools(
        string $systemInstruction,
        array $contents,
        array $functionDeclarations,
        Closure $toolExecutor,
        int $maxRounds = 3,
        int $maxOutputTokens = 2048,
        ?array $finalResponseSchema = null,
        ?Closure $onProgress = null
    ): array {
        $startedAt = microtime(true);
        $totalPromptTokens = 0;
        $totalCompletionTokens = 0;
        $toolCallsCount = 0;
        $toolTrace = [];
        $workingContents = $contents;
        $preferredModel = null;

        for ($round = 0; $round <= $maxRounds; $round++) {
            $isFinalForcedRound = $round === $maxRounds;
            $needsToolPlanning = $round === 0 && ! empty($functionDeclarations);

            $generationConfig = [
                'temperature' => 0.3,
                'maxOutputTokens' => $maxOutputTokens,
            ];

            $payload = [
                'systemInstruction' => [
                    'parts' => [['text' => $systemInstruction]],
                ],
                'contents' => $workingContents,
                'generationConfig' => $generationConfig,
            ];

            if (! $isFinalForcedRound && ! empty($functionDeclarations)) {
                $payload['tools'] = [
                    ['functionDeclarations' => $functionDeclarations],
                ];
            } elseif ($finalResponseSchema !== null) {
                $payload['generationConfig']['responseMimeType'] = 'application/json';
                $payload['generationConfig']['responseSchema'] = $finalResponseSchema;
            }

            [$response, $preferredModel] = $this->callGenerateContentWithFailover($payload, $preferredModel, $needsToolPlanning);
            $usage = $response['usageMetadata'] ?? [];
            $totalPromptTokens += (int) ($usage['promptTokenCount'] ?? 0);
            $totalCompletionTokens += (int) ($usage['candidatesTokenCount'] ?? 0);

            $parts = data_get($response, 'candidates.0.content.parts', []);
            if (! is_array($parts)) {
                $parts = [];
            }

            $functionCalls = array_values(array_filter(
                $parts,
                fn ($part) => is_array($part) && isset($part['functionCall']['name'])
            ));

            if (! empty($functionCalls) && ! $isFinalForcedRound) {
                $normalizedModelParts = array_map(function ($part) {
                    if (is_array($part) && isset($part['functionCall']) && is_array($part['functionCall'])) {
                        $args = $part['functionCall']['args'] ?? [];
                        if (is_array($args) && empty($args)) {
                            $part['functionCall']['args'] = (object) [];
                        }
                    }

                    return $part;
                }, $parts);

                $workingContents[] = [
                    'role' => 'model',
                    'parts' => $normalizedModelParts,
                ];

                $responseParts = [];
                foreach ($functionCalls as $callPart) {
                    $fnName = (string) $callPart['functionCall']['name'];
                    $fnArgs = is_array($callPart['functionCall']['args'] ?? null)
                        ? $callPart['functionCall']['args']
                        : [];

                    $toolCallsCount++;
                    if ($onProgress !== null) {
                        $onProgress('tool_start', [
                            'tool' => $fnName,
                            'args' => $fnArgs,
                            'round' => $round,
                        ]);
                    }

                    $toolResult = $toolExecutor($fnName, $fnArgs);
                    $resultCount = is_array($toolResult['items'] ?? null) ? count($toolResult['items']) : null;
                    $toolTrace[] = [
                        'tool' => $fnName,
                        'args' => $fnArgs,
                        'result_count' => $resultCount,
                    ];

                    if ($onProgress !== null) {
                        $onProgress('tool_done', [
                            'tool' => $fnName,
                            'args' => $fnArgs,
                            'result_count' => $resultCount,
                            'round' => $round,
                        ]);
                    }

                    $responseParts[] = [
                        'functionResponse' => [
                            'name' => $fnName,
                            'response' => empty($toolResult) ? (object) [] : $toolResult,
                        ],
                    ];
                }

                $workingContents[] = [
                    'role' => 'user',
                    'parts' => $responseParts,
                ];

                continue;
            }

            $text = $this->extractTextFromParts($parts);
            $parsedJson = $this->tryParseJson($text);

            // Structured JSON formatting pass when the model answered in free text on a tool-enabled round
            if ($parsedJson === null && $finalResponseSchema !== null && ! $isFinalForcedRound) {
                if ($onProgress !== null) {
                    $onProgress('formatting', []);
                }

                $workingContents[] = [
                    'role' => 'model',
                    'parts' => [['text' => $text]],
                ];
                $workingContents[] = [
                    'role' => 'user',
                    'parts' => [['text' => 'Hãy xuất lại kết quả tư vấn trên dưới đúng định dạng JSON schema đã yêu cầu, giữ nguyên toàn bộ ID dịch vụ thật đã tra cứu.']],
                ];

                $jsonPayload = [
                    'systemInstruction' => [
                        'parts' => [['text' => $systemInstruction]],
                    ],
                    'contents' => $workingContents,
                    'generationConfig' => [
                        'temperature' => 0.2,
                        'maxOutputTokens' => $maxOutputTokens,
                        'responseMimeType' => 'application/json',
                        'responseSchema' => $finalResponseSchema,
                    ],
                ];

                [$jsonResponse, $preferredModel] = $this->callGenerateContentWithFailover($jsonPayload, $preferredModel, false);
                $jsonUsage = $jsonResponse['usageMetadata'] ?? [];
                $totalPromptTokens += (int) ($jsonUsage['promptTokenCount'] ?? 0);
                $totalCompletionTokens += (int) ($jsonUsage['candidatesTokenCount'] ?? 0);

                $jsonParts = data_get($jsonResponse, 'candidates.0.content.parts', []);
                $jsonText = $this->extractTextFromParts(is_array($jsonParts) ? $jsonParts : []);
                $parsedJson = $this->tryParseJson($jsonText);
                if ($parsedJson !== null) {
                    $text = $jsonText;
                }
            }

            return [
                'text' => $text,
                'json' => $parsedJson,
                'model_used' => $preferredModel ?? (string) config('services.gemini.model', 'gemini-3.5-flash'),
                'prompt_tokens' => $totalPromptTokens,
                'completion_tokens' => $totalCompletionTokens,
                'tool_calls_count' => $toolCallsCount,
                'tool_trace' => $toolTrace,
                'latency_ms' => (int) round((microtime(true) - $startedAt) * 1000),
            ];
        }

        throw new RuntimeException('Trợ lý AI không thể hoàn tất phân tích trong số bước cho phép. Vui lòng thử lại với yêu cầu ngắn gọn hơn.');
    }

    /**
     * Execute a stateless 1-shot Structured Output JSON generation with automatic model failover.
     *
     * @param  array<string, mixed>  $responseSchema
     * @return array{
     *     json: array<string, mixed>,
     *     model_used: string,
     *     prompt_tokens: int,
     *     completion_tokens: int,
     *     latency_ms: int
     * }
     */
    public function generateStructuredJson(
        string $systemInstruction,
        string $userPrompt,
        array $responseSchema,
        int $maxOutputTokens = 3072,
        float $temperature = 0.5
    ): array {
        $startedAt = microtime(true);

        $payload = [
            'systemInstruction' => [
                'parts' => [['text' => $systemInstruction]],
            ],
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => [['text' => $userPrompt]],
                ],
            ],
            'generationConfig' => [
                'temperature' => $temperature,
                'maxOutputTokens' => $maxOutputTokens,
                'responseMimeType' => 'application/json',
                'responseSchema' => $responseSchema,
            ],
        ];

        [$response, $modelUsed] = $this->callGenerateContentWithFailover($payload, null, false);
        $usage = $response['usageMetadata'] ?? [];
        $parts = data_get($response, 'candidates.0.content.parts', []);
        $text = $this->extractTextFromParts(is_array($parts) ? $parts : []);
        $decoded = $this->tryParseJson($text);

        if (! is_array($decoded)) {
            throw new RuntimeException('AI trả về định dạng chưa hợp lệ. Vui lòng bấm tạo lại.');
        }

        return [
            'json' => $decoded,
            'model_used' => $modelUsed,
            'prompt_tokens' => (int) ($usage['promptTokenCount'] ?? 0),
            'completion_tokens' => (int) ($usage['candidatesTokenCount'] ?? 0),
            'latency_ms' => (int) round((microtime(true) - $startedAt) * 1000),
        ];
    }

    /**
     * Call Gemini with automatic failover across primary + fallback models so a single congested
     * or deprecated model never hangs the user request.
     *
     * @param  array<string, mixed>  $payload
     * @return array{0: array<string, mixed>, 1: string}
     */
    private function callGenerateContentWithFailover(
        array $payload,
        ?string $preferredModel,
        bool $needsToolPlanning
    ): array {
        $apiKey = trim((string) config('services.gemini.api_key', ''));
        if ($apiKey === '' || $apiKey === 'your_gemini_api_key') {
            throw new RuntimeException('Hệ thống chưa cấu hình GEMINI_API_KEY. Vui lòng liên hệ quản trị viên.');
        }

        // Prevent PHP web SAPI default 30s fatal timeout during multi-step failover
        if (function_exists('set_time_limit')) {
            @set_time_limit(90);
        }

        $baseUrl = rtrim((string) config('services.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta'), '/');
        $timeout = max(8, min(35, (int) config('services.gemini.timeout', 25)));
        $models = $this->resolveModelChain($preferredModel);

        $lastError = 'Trợ lý AI tạm thời không thể phản hồi. Vui lòng thử lại sau.';
        $wasRateLimited = false;

        foreach ($models as $index => $model) {
            $modelPayload = $this->applyModelSpecificThinkingConfig($payload, $model, $needsToolPlanning);
            $endpoint = "{$baseUrl}/models/{$model}:generateContent";

            try {
                $response = Http::connectTimeout(8)
                    ->timeout($timeout)
                    ->withOptions([
                        'curl' => defined('CURLOPT_IPRESOLVE') && defined('CURL_IPRESOLVE_V4')
                            ? [CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4]
                            : [],
                    ])
                    ->withHeaders([
                        'x-goog-api-key' => $apiKey,
                        'Content-Type' => 'application/json',
                    ])
                    ->post($endpoint, $modelPayload);
            } catch (ConnectionException $e) {
                Log::warning("Gemini model [{$model}] timed out or failed to connect: ".$e->getMessage());
                $lastError = 'Kết nối tới máy chủ AI bị chậm. Vui lòng thử lại sau giây lát.';

                continue;
            }

            if ($response->successful()) {
                $json = $response->json();
                if (is_array($json)) {
                    return [$json, $model];
                }
                $lastError = 'Phản hồi từ trợ lý AI không hợp lệ.';

                continue;
            }

            $status = $response->status();
            $errMsg = (string) data_get($response->json(), 'error.message', '');

            Log::warning("Gemini model [{$model}] failed", [
                'status' => $status,
                'error' => $errMsg,
                'attempt' => $index + 1,
            ]);

            if ($status === 429) {
                $wasRateLimited = true;
                $lastError = 'Trợ lý AI đang nhận nhiều yêu cầu. Vui lòng chờ vài giây rồi thử lại.';

                continue;
            }

            // Retry with next model on deprecated (404), overloaded/unavailable (500/502/503/504), or incompatible thinking param (400)
            if (in_array($status, [400, 404, 500, 502, 503, 504], true)) {
                continue;
            }

            break;
        }

        if ($wasRateLimited) {
            throw new RuntimeException('Trợ lý AI đang nhận nhiều yêu cầu. Vui lòng chờ vài giây rồi thử lại.');
        }

        throw new RuntimeException($lastError);
    }

    /**
     * Build ordered unique list of models to try.
     *
     * @return array<int, string>
     */
    private function resolveModelChain(?string $preferredModel): array
    {
        $primary = trim((string) config('services.gemini.model', 'gemini-3.5-flash'));
        $fallbacks = config('services.gemini.fallback_models', ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest']);
        if (! is_array($fallbacks)) {
            $fallbacks = [];
        }

        $ordered = array_filter(array_merge(
            [$preferredModel, $primary],
            $fallbacks
        ), fn ($m) => is_string($m) && trim($m) !== '');

        return array_values(array_unique(array_map('trim', $ordered)));
    }

    /**
     * Adapt thinkingConfig to each Gemini family so responses stay fast (1-5s) and never trigger 400.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function applyModelSpecificThinkingConfig(array $payload, string $model, bool $needsToolPlanning): array
    {
        $lower = strtolower($model);
        unset($payload['generationConfig']['thinkingConfig']);

        if (str_starts_with($lower, 'gemini-2.5-')) {
            $payload['generationConfig']['thinkingConfig'] = [
                'thinkingBudget' => $needsToolPlanning ? 256 : 0,
            ];
        } elseif (str_starts_with($lower, 'gemini-3')) {
            $isLite = str_contains($lower, 'lite');
            $payload['generationConfig']['thinkingConfig'] = [
                'thinkingLevel' => $isLite && ! $needsToolPlanning ? 'MINIMAL' : 'LOW',
            ];
        }

        return $payload;
    }

    /**
     * @param  array<int, mixed>  $parts
     */
    private function extractTextFromParts(array $parts): string
    {
        $chunks = [];
        foreach ($parts as $part) {
            if (is_array($part) && isset($part['text']) && is_string($part['text'])) {
                $chunks[] = $part['text'];
            }
        }

        return trim(implode("\n", $chunks));
    }

    /**
     * @return array<string, mixed>|null
     */
    private function tryParseJson(string $text): ?array
    {
        $clean = trim($text);
        if ($clean === '') {
            return null;
        }

        if (preg_match('/```(?:json)?\s*(\{.*\})\s*```/s', $clean, $matches)) {
            $clean = trim($matches[1]);
        }

        $decoded = json_decode($clean, true);

        return is_array($decoded) ? $decoded : null;
    }
}

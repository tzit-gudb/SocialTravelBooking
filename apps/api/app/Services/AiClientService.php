<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AiClientService
{
    public function isEnabled(): bool
    {
        return (bool) config('ai.enabled', false);
    }

    public function baseUrl(): string
    {
        return rtrim((string) config('ai.base_url', 'http://127.0.0.1:8001'), '/');
    }

    /**
     * Call FastAPI /predict/absa (ONNX INT8 BamiBERT + ViSoBERT 4A Ensemble).
     *
     * @return array<string, mixed>|null
     */
    public function predictAbsa(string $text, string $serviceType = 'hotel'): ?array
    {
        if (! $this->isEnabled() || trim($text) === '') {
            return null;
        }

        try {
            $response = Http::timeout((int) config('ai.timeout', 15))
                ->acceptJson()
                ->post($this->baseUrl().'/predict/absa', [
                    'text' => $text,
                    'service_type' => strtolower(trim($serviceType ?: 'hotel')),
                ]);

            if (! $response->successful()) {
                Log::warning('AI Service /predict/absa trả về lỗi HTTP '.$response->status(), [
                    'body' => $response->body(),
                ]);

                return null;
            }

            $data = $response->json();

            return is_array($data) ? $data : null;
        } catch (\Throwable $e) {
            Log::warning('Không thể kết nối AI Service (/predict/absa): '.$e->getMessage());

            return null;
        }
    }

    /**
     * Call FastAPI /predict/moderation (ONNX INT8 ViSoBERT 5A Pretrained).
     * Uses a tight timeout so inline post/comment moderation never blocks UX.
     *
     * @return array<string, mixed>|null
     */
    public function predictModeration(string $text, string $context = 'social', int $timeoutSeconds = 4): ?array
    {
        if (! $this->isEnabled() || trim($text) === '') {
            return null;
        }

        try {
            $response = Http::timeout($timeoutSeconds)
                ->acceptJson()
                ->post($this->baseUrl().'/predict/moderation', [
                    'text' => $text,
                    'context' => $context === 'review' ? 'review' : 'social',
                ]);

            if (! $response->successful()) {
                Log::warning('AI Service /predict/moderation trả về lỗi HTTP '.$response->status(), [
                    'body' => $response->body(),
                ]);

                return null;
            }

            $data = $response->json();

            return is_array($data) ? $data : null;
        } catch (\Throwable $e) {
            Log::warning('Không thể kết nối AI Service (/predict/moderation): '.$e->getMessage());

            return null;
        }
    }

    /**
     * @return array<string, mixed>|null
     */
    public function health(): ?array
    {
        try {
            $response = Http::timeout(3)->acceptJson()->get($this->baseUrl().'/health');

            return $response->successful() && is_array($response->json()) ? $response->json() : null;
        } catch (\Throwable) {
            return null;
        }
    }
}

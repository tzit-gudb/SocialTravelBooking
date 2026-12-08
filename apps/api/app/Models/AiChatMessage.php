<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiChatMessage extends Model
{
    use HasFactory;

    protected $fillable = [
        'session_id',
        'role',
        'content',
        'structured_payload',
        'prompt_tokens',
        'completion_tokens',
        'tool_calls_count',
        'latency_ms',
    ];

    protected function casts(): array
    {
        return [
            'structured_payload' => 'array',
            'prompt_tokens' => 'integer',
            'completion_tokens' => 'integer',
            'tool_calls_count' => 'integer',
            'latency_ms' => 'integer',
        ];
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(AiChatSession::class, 'session_id');
    }
}

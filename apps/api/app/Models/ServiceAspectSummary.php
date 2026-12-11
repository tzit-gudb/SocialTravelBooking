<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ServiceAspectSummary extends Model
{
    use HasFactory;

    protected $fillable = [
        'service_id',
        'aspect',
        'avg_score',
        'mention_count',
        'positive_count',
        'neutral_count',
        'negative_count',
        'top_keywords',
        'ai_summary',
        'summarized_mention_count',
        'summarized_at',
    ];

    protected function casts(): array
    {
        return [
            'avg_score' => 'float',
            'mention_count' => 'integer',
            'positive_count' => 'integer',
            'neutral_count' => 'integer',
            'negative_count' => 'integer',
            'top_keywords' => 'array',
            'summarized_mention_count' => 'integer',
            'summarized_at' => 'datetime',
        ];
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }
}

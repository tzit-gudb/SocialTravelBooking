<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReviewAspectSentiment extends Model
{
    use HasFactory;

    protected $fillable = [
        'review_id',
        'aspect',
        'polarity',
        'soft_score',
        'confidence',
        'prob_positive',
        'prob_neutral',
        'prob_negative',
        'keywords',
    ];

    protected function casts(): array
    {
        return [
            'soft_score' => 'float',
            'confidence' => 'float',
            'prob_positive' => 'float',
            'prob_neutral' => 'float',
            'prob_negative' => 'float',
            'keywords' => 'array',
        ];
    }

    public function review(): BelongsTo
    {
        return $this->belongsTo(Review::class);
    }
}

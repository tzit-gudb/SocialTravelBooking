<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Review extends Model
{
    use HasFactory;

    protected $fillable = [
        'booking_id',
        'service_id',
        'user_id',
        'rating',
        'ai_overall_score',
        'ai_status',
        'ai_analyzed_at',
        'is_hidden',
        'cleanliness_rating',
        'service_rating',
        'location_rating',
        'value_rating',
        'content',
        'aspect_comments',
        'pros',
        'cons',
        'is_recommended',
        'images',
        'provider_reply',
        'provider_reply_at',
    ];

    protected function casts(): array
    {
        return [
            'rating' => 'integer',
            'ai_overall_score' => 'float',
            'ai_analyzed_at' => 'datetime',
            'is_hidden' => 'boolean',
            'cleanliness_rating' => 'integer',
            'service_rating' => 'integer',
            'location_rating' => 'integer',
            'value_rating' => 'integer',
            'aspect_comments' => 'array',
            'is_recommended' => 'boolean',
            'images' => 'array',
            'provider_reply_at' => 'datetime',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function aspectSentiments(): HasMany
    {
        return $this->hasMany(ReviewAspectSentiment::class);
    }
}

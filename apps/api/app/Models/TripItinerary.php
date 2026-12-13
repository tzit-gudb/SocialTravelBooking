<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TripItinerary extends Model
{
    use HasFactory;

    protected $table = 'trip_itineraries';

    protected $fillable = [
        'user_id',
        'title',
        'province_slug',
        'province_name',
        'hub_slug',
        'start_date',
        'end_date',
        'days_count',
        'travelers_count',
        'group_type',
        'budget_vnd',
        'pace',
        'preferences',
        'members',
        'origin_mode',
        'ai_prompt',
        'total_estimated_cost_vnd',
        'total_distance_km',
        'total_travel_minutes',
        'is_public',
        'clones_count',
        'cloned_from_id',
        'shared_post_id',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date:Y-m-d',
            'end_date' => 'date:Y-m-d',
            'days_count' => 'integer',
            'travelers_count' => 'integer',
            'budget_vnd' => 'integer',
            'preferences' => 'array',
            'members' => 'array',
            'total_estimated_cost_vnd' => 'integer',
            'total_distance_km' => 'float',
            'total_travel_minutes' => 'integer',
            'is_public' => 'boolean',
            'clones_count' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(TripItineraryItem::class, 'itinerary_id')
            ->orderBy('day_number')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(TripExpense::class, 'itinerary_id')
            ->orderByDesc('expense_date')
            ->orderByDesc('id');
    }

    public function clonedFrom(): BelongsTo
    {
        return $this->belongsTo(self::class, 'cloned_from_id');
    }

    public function sharedPost(): BelongsTo
    {
        return $this->belongsTo(Post::class, 'shared_post_id');
    }
}

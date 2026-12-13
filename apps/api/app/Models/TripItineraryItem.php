<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TripItineraryItem extends Model
{
    use HasFactory;

    protected $table = 'trip_itinerary_items';

    protected $fillable = [
        'itinerary_id',
        'day_number',
        'sort_order',
        'time_slot',
        'start_time',
        'duration_min',
        'poi_id',
        'service_id',
        'external_id',
        'custom_name',
        'address',
        'lat',
        'lng',
        'poi_category',
        'price_source',
        'estimated_cost_vnd',
        'estimated_cost_low_vnd',
        'estimated_cost_high_vnd',
        'image_url',
        'notes',
        'distance_from_prev_km',
        'travel_minutes_from_prev',
        'route_geometry',
        'route_source',
        'ai_reason',
    ];

    protected function casts(): array
    {
        return [
            'day_number' => 'integer',
            'sort_order' => 'integer',
            'duration_min' => 'integer',
            'lat' => 'float',
            'lng' => 'float',
            'estimated_cost_vnd' => 'integer',
            'estimated_cost_low_vnd' => 'integer',
            'estimated_cost_high_vnd' => 'integer',
            'distance_from_prev_km' => 'float',
            'travel_minutes_from_prev' => 'integer',
            'route_geometry' => 'array',
        ];
    }

    public function itinerary(): BelongsTo
    {
        return $this->belongsTo(TripItinerary::class, 'itinerary_id');
    }

    public function poi(): BelongsTo
    {
        return $this->belongsTo(VietnamPoi::class, 'poi_id');
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class, 'service_id');
    }
}

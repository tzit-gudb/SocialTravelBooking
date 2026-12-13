<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VietnamPoi extends Model
{
    use HasFactory;

    protected $table = 'vietnam_pois';

    protected $fillable = [
        'external_id',
        'source',
        'service_id',
        'name',
        'name_unaccent',
        'province_slug',
        'province_name',
        'sub_location_slug',
        'district_name',
        'address',
        'lat',
        'lng',
        'poi_category',
        'sub_category',
        'vibe_tags',
        'suitable_slots',
        'opening_hours_raw',
        'price_source',
        'cost_confidence',
        'estimated_cost_vnd',
        'estimated_cost_low_vnd',
        'estimated_cost_high_vnd',
        'estimated_duration_min',
        'popularity_score',
        'rating_score',
        'image_url',
        'wikidata_id',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'lat' => 'float',
            'lng' => 'float',
            'vibe_tags' => 'array',
            'suitable_slots' => 'array',
            'estimated_cost_vnd' => 'integer',
            'estimated_cost_low_vnd' => 'integer',
            'estimated_cost_high_vnd' => 'integer',
            'estimated_duration_min' => 'integer',
            'popularity_score' => 'float',
            'rating_score' => 'float',
        ];
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }
}

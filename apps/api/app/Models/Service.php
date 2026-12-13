<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Service extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'provider_id',
        'category_id',
        'location_id',
        'name',
        'slug',
        'description',
        'type',
        'status',
        'base_price',
        'price_unit',
        'address',
        'latitude',
        'longitude',
        'amenities',
        'includes',
        'excludes',
        'rating_avg',
        'ai_review_summary',
        'ai_summary_updated_at',
        'total_bookings',
        'rejection_reason',
    ];

    protected function casts(): array
    {
        return [
            'base_price' => 'decimal:2',
            'latitude' => 'float',
            'longitude' => 'float',
            'rating_avg' => 'float',
            'ai_summary_updated_at' => 'datetime',
            'amenities' => 'array',
            'includes' => 'array',
            'excludes' => 'array',
            'total_bookings' => 'integer',
        ];
    }

    public function provider(): BelongsTo
    {
        return $this->belongsTo(ProviderProfile::class, 'provider_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function media(): HasMany
    {
        return $this->hasMany(ServiceMedia::class)->orderBy('sort_order', 'asc');
    }

    public function coverMedia(): HasOne
    {
        return $this->hasOne(ServiceMedia::class)
            ->orderByDesc('is_cover')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->limit(1);
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(ServiceSchedule::class)->orderBy('day_number', 'asc');
    }

    public function roomTypes(): HasMany
    {
        return $this->hasMany(HotelRoomType::class);
    }

    public function availability(): HasMany
    {
        return $this->hasMany(ServiceAvailability::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class)->latest();
    }

    public function aspectSummaries(): HasMany
    {
        return $this->hasMany(ServiceAspectSummary::class);
    }

    public function policies(): BelongsToMany
    {
        return $this->belongsToMany(ServicePolicy::class, 'service_policy_assignments', 'service_id', 'service_policy_id')
            ->withTimestamps();
    }

    public function promotions(): HasMany
    {
        return $this->hasMany(ServicePromotion::class);
    }
}

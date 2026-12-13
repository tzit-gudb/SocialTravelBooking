<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TripExpense extends Model
{
    use HasFactory;

    protected $table = 'trip_expenses';

    protected $fillable = [
        'itinerary_id',
        'user_id',
        'title',
        'category',
        'amount_vnd',
        'expense_date',
        'day_number',
        'paid_by',
        'split_type',
        'split_between',
        'is_settled',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'amount_vnd' => 'integer',
            'expense_date' => 'date:Y-m-d',
            'day_number' => 'integer',
            'split_between' => 'array',
            'is_settled' => 'boolean',
        ];
    }

    public function itinerary(): BelongsTo
    {
        return $this->belongsTo(TripItinerary::class, 'itinerary_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trip_itineraries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title', 200);
            $table->string('province_slug', 80)->index();
            $table->string('province_name', 120);
            $table->string('hub_slug', 80)->nullable();
            $table->date('start_date')->nullable();
            $table->unsignedSmallInteger('days_count')->default(2);
            $table->unsignedSmallInteger('travelers_count')->default(2);
            $table->string('group_type', 30)->default('friends');
            $table->unsignedBigInteger('budget_vnd')->nullable();
            $table->string('pace', 30)->default('moderate');
            $table->jsonb('preferences')->nullable();
            $table->string('origin_mode', 30)->default('manual'); // manual | ai_generated
            $table->text('ai_prompt')->nullable();
            $table->unsignedBigInteger('total_estimated_cost_vnd')->default(0);
            $table->float('total_distance_km')->default(0);
            $table->unsignedInteger('total_travel_minutes')->default(0);
            $table->boolean('is_public')->default(false)->index();
            $table->foreignId('shared_post_id')->nullable()->constrained('posts')->nullOnDelete();
            $table->timestamps();

            $table->index(['user_id', 'updated_at'], 'idx_trip_itineraries_user_updated');
        });

        Schema::create('trip_itinerary_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('itinerary_id')->constrained('trip_itineraries')->cascadeOnDelete();
            $table->unsignedSmallInteger('day_number');
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->string('time_slot', 30)->default('morning'); // morning | lunch | afternoon | dinner | evening | stay
            $table->string('start_time', 10)->nullable();
            $table->unsignedSmallInteger('duration_min')->default(60);

            $table->foreignId('poi_id')->nullable()->constrained('vietnam_pois')->nullOnDelete();
            $table->foreignId('service_id')->nullable()->constrained('services')->nullOnDelete();
            $table->string('external_id', 120)->nullable();
            $table->string('custom_name', 255);
            $table->string('address', 500)->nullable();
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->string('poi_category', 40)->default('attraction');

            $table->string('price_source', 40)->default('user_custom');
            $table->unsignedInteger('estimated_cost_vnd')->default(0);
            $table->unsignedInteger('estimated_cost_low_vnd')->nullable();
            $table->unsignedInteger('estimated_cost_high_vnd')->nullable();
            $table->text('image_url')->nullable();
            $table->text('notes')->nullable();

            $table->float('distance_from_prev_km')->default(0);
            $table->unsignedSmallInteger('travel_minutes_from_prev')->default(0);
            $table->jsonb('route_geometry')->nullable();
            $table->string('route_source', 30)->default('none'); // osrm | haversine_fallback | none
            $table->text('ai_reason')->nullable();
            $table->timestamps();

            $table->index(['itinerary_id', 'day_number', 'sort_order'], 'idx_trip_items_itin_day_order');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trip_itinerary_items');
        Schema::dropIfExists('trip_itineraries');
    }
};

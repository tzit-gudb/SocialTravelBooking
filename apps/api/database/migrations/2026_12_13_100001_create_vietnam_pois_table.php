<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            try {
                DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
                DB::statement('CREATE EXTENSION IF NOT EXISTS unaccent');
            } catch (Throwable) {
                // Bỏ qua nếu quyền DB user không đủ tạo extension (sẽ dùng B-tree / ILIKE fallback)
            }
        }

        Schema::create('vietnam_pois', function (Blueprint $table) {
            $table->id();
            $table->string('external_id', 120)->unique();
            $table->string('source', 30)->default('osm'); // osm | stb_service | custom
            $table->foreignId('service_id')->nullable()->constrained('services')->nullOnDelete();

            $table->string('name', 255);
            $table->string('name_unaccent', 255)->index();
            $table->string('province_slug', 80)->index();
            $table->string('province_name', 120);
            $table->string('sub_location_slug', 80)->nullable()->index();
            $table->string('district_name', 120)->nullable();
            $table->string('address', 500)->nullable();

            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);

            $table->string('poi_category', 40)->index();
            $table->string('sub_category', 80)->nullable();
            $table->jsonb('vibe_tags')->nullable();
            $table->jsonb('suitable_slots')->nullable();
            $table->text('opening_hours_raw')->nullable();

            $table->string('price_source', 40)->default('ai_estimated'); // official_stb | osm_fee | curated_flagship_2026 | ai_estimated | user_custom
            $table->string('cost_confidence', 20)->default('medium'); // high | medium | low
            $table->unsignedInteger('estimated_cost_vnd')->default(0);
            $table->unsignedInteger('estimated_cost_low_vnd')->nullable();
            $table->unsignedInteger('estimated_cost_high_vnd')->nullable();
            $table->unsignedSmallInteger('estimated_duration_min')->default(60);

            $table->float('popularity_score')->default(0);
            $table->float('rating_score')->nullable();
            $table->text('image_url')->nullable();
            $table->string('wikidata_id', 40)->nullable();
            $table->text('description')->nullable();
            $table->timestamps();

            $table->index(['province_slug', 'poi_category'], 'idx_vietnam_pois_prov_cat');
            $table->index(['sub_location_slug', 'poi_category'], 'idx_vietnam_pois_sub_cat');
            $table->index(['lat', 'lng'], 'idx_vietnam_pois_coords');
            $table->index(['source', 'service_id'], 'idx_vietnam_pois_source_svc');
            $table->index(['province_slug', 'popularity_score'], 'idx_vietnam_pois_prov_pop');
        });

        if (DB::getDriverName() === 'pgsql') {
            try {
                DB::statement('CREATE INDEX idx_vietnam_pois_name_trgm ON vietnam_pois USING gin (name_unaccent gin_trgm_ops)');
            } catch (Throwable) {
                // Fallback B-tree index đã tạo sẵn ở trên
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('vietnam_pois');
    }
};

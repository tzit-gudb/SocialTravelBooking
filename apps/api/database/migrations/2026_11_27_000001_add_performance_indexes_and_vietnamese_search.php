<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        // 1. Kích hoạt extension tìm kiếm tiếng Việt không dấu & trigram
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
        DB::statement('CREATE EXTENSION IF NOT EXISTS unaccent');

        // Hàm immutable hỗ trợ tạo GIN index trực tiếp cho tìm kiếm tiếng Việt không dấu (bao gồm Đ/đ)
        DB::statement(<<<'SQL'
            CREATE OR REPLACE FUNCTION immutable_unaccent(text)
            RETURNS text
            LANGUAGE sql
            IMMUTABLE PARALLEL SAFE STRICT
            AS $$ SELECT lower(translate(public.unaccent('public.unaccent', $1), 'Đđ', 'Dd')) $$
        SQL);

        // 2. Chuyển các cột thuộc tính lọc (amenities, includes, excludes) từ json sang jsonb + GIN Index
        DB::statement('ALTER TABLE services ALTER COLUMN amenities TYPE jsonb USING amenities::jsonb');
        DB::statement('ALTER TABLE services ALTER COLUMN includes TYPE jsonb USING includes::jsonb');
        DB::statement('ALTER TABLE services ALTER COLUMN excludes TYPE jsonb USING excludes::jsonb');
        DB::statement('ALTER TABLE hotel_room_types ALTER COLUMN amenities TYPE jsonb USING amenities::jsonb');

        DB::statement('CREATE INDEX IF NOT EXISTS services_amenities_gin_idx ON services USING GIN (amenities)');
        DB::statement('CREATE INDEX IF NOT EXISTS services_includes_gin_idx ON services USING GIN (includes)');
        DB::statement('CREATE INDEX IF NOT EXISTS hotel_room_types_amenities_gin_idx ON hotel_room_types USING GIN (amenities)');

        // 3. GIN Trigram Indexes cho tìm kiếm tiếng Việt không dấu cực nhanh trên services, locations, posts
        DB::statement("CREATE INDEX IF NOT EXISTS services_search_trgm_idx ON services USING GIN (immutable_unaccent(coalesce(name, '') || ' ' || coalesce(address, '') || ' ' || coalesce(description, '')) gin_trgm_ops)");
        DB::statement("CREATE INDEX IF NOT EXISTS locations_name_trgm_idx ON locations USING GIN (immutable_unaccent(coalesce(name, '')) gin_trgm_ops)");
        DB::statement("CREATE INDEX IF NOT EXISTS posts_search_trgm_idx ON posts USING GIN (immutable_unaccent(coalesce(content, '') || ' ' || coalesce(location_name, '')) gin_trgm_ops)");

        // 4. Composite & Partial Indexes cho Booking Engine, Cron Automation, Social Feed, Notifications & Reviews
        DB::statement('CREATE INDEX IF NOT EXISTS bookings_availability_lookup_idx ON bookings (service_id, room_type_id, status, start_date, end_date)');
        DB::statement("CREATE INDEX IF NOT EXISTS bookings_pending_expires_partial_idx ON bookings (payment_expires_at) WHERE status = 'pending_payment'");
        DB::statement("CREATE INDEX IF NOT EXISTS bookings_active_lifecycle_partial_idx ON bookings (status, end_date) WHERE status IN ('confirmed', 'checked_in')");
        DB::statement('CREATE INDEX IF NOT EXISTS bookings_created_status_idx ON bookings (created_at, status)');

        DB::statement('CREATE INDEX IF NOT EXISTS posts_feed_listing_idx ON posts (is_hidden, visibility, is_pinned DESC, created_at DESC)');
        DB::statement('CREATE INDEX IF NOT EXISTS social_notifications_inbox_desc_idx ON social_notifications (user_id, is_read, created_at DESC)');
        DB::statement('CREATE INDEX IF NOT EXISTS reviews_service_rating_created_idx ON reviews (service_id, rating, created_at DESC)');
        DB::statement('CREATE INDEX IF NOT EXISTS service_media_cover_lookup_idx ON service_media (service_id, is_cover DESC, sort_order ASC, id ASC)');
        DB::statement('CREATE INDEX IF NOT EXISTS service_promotions_active_lookup_idx ON service_promotions (service_id, is_active, holiday_campaign_id)');
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement('DROP INDEX IF EXISTS service_promotions_active_lookup_idx');
        DB::statement('DROP INDEX IF EXISTS service_media_cover_lookup_idx');
        DB::statement('DROP INDEX IF EXISTS reviews_service_rating_created_idx');
        DB::statement('DROP INDEX IF EXISTS social_notifications_inbox_desc_idx');
        DB::statement('DROP INDEX IF EXISTS posts_feed_listing_idx');

        DB::statement('DROP INDEX IF EXISTS bookings_created_status_idx');
        DB::statement('DROP INDEX IF EXISTS bookings_active_lifecycle_partial_idx');
        DB::statement('DROP INDEX IF EXISTS bookings_pending_expires_partial_idx');
        DB::statement('DROP INDEX IF EXISTS bookings_availability_lookup_idx');

        DB::statement('DROP INDEX IF EXISTS posts_search_trgm_idx');
        DB::statement('DROP INDEX IF EXISTS locations_name_trgm_idx');
        DB::statement('DROP INDEX IF EXISTS services_search_trgm_idx');

        DB::statement('DROP INDEX IF EXISTS hotel_room_types_amenities_gin_idx');
        DB::statement('DROP INDEX IF EXISTS services_includes_gin_idx');
        DB::statement('DROP INDEX IF EXISTS services_amenities_gin_idx');

        DB::statement('ALTER TABLE hotel_room_types ALTER COLUMN amenities TYPE json USING amenities::json');
        DB::statement('ALTER TABLE services ALTER COLUMN excludes TYPE json USING excludes::json');
        DB::statement('ALTER TABLE services ALTER COLUMN includes TYPE json USING includes::json');
        DB::statement('ALTER TABLE services ALTER COLUMN amenities TYPE json USING amenities::json');

        DB::statement('DROP FUNCTION IF EXISTS immutable_unaccent(text)');
    }
};

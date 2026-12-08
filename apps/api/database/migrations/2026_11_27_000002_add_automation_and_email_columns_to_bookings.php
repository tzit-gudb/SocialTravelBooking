<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add lifecycle automation & email deduplication columns to bookings,
     * expand bookings.status check constraint with 'no_show', and add
     * supporting partial/composite indexes for scheduler jobs.
     */
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            if (! Schema::hasColumn('bookings', 'actual_checkout_at')) {
                $table->timestamp('actual_checkout_at')->nullable()->after('checkout_requested_at');
            }
            if (! Schema::hasColumn('bookings', 'completed_at')) {
                $table->timestamp('completed_at')->nullable()->after('actual_checkout_at');
            }
            if (! Schema::hasColumn('bookings', 'reminder_sent_at')) {
                $table->timestamp('reminder_sent_at')->nullable()->after('cancelled_at');
            }
            if (! Schema::hasColumn('bookings', 'review_prompt_sent_at')) {
                $table->timestamp('review_prompt_sent_at')->nullable()->after('reminder_sent_at');
            }
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check');
            DB::statement("ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK ((status)::text = ANY ((ARRAY['pending_payment'::character varying, 'confirmed'::character varying, 'checked_in'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'refunded'::character varying, 'no_show'::character varying])::text[]))");

            DB::statement("CREATE INDEX IF NOT EXISTS idx_bookings_reminder_due ON bookings (start_date) WHERE status = 'confirmed' AND reminder_sent_at IS NULL");
            DB::statement("CREATE INDEX IF NOT EXISTS idx_bookings_review_prompt_due ON bookings (completed_at) WHERE status = 'completed' AND review_prompt_sent_at IS NULL");
            DB::statement("CREATE INDEX IF NOT EXISTS idx_bookings_auto_checkout_due ON bookings (end_date, checkout_requested_at) WHERE status = 'checked_in'");
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('DROP INDEX IF EXISTS idx_bookings_reminder_due');
            DB::statement('DROP INDEX IF EXISTS idx_bookings_review_prompt_due');
            DB::statement('DROP INDEX IF EXISTS idx_bookings_auto_checkout_due');

            DB::statement("UPDATE bookings SET status = 'cancelled' WHERE status = 'no_show'");
            DB::statement('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check');
            DB::statement("ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK ((status)::text = ANY ((ARRAY['pending_payment'::character varying, 'confirmed'::character varying, 'checked_in'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'refunded'::character varying])::text[]))");
        }

        Schema::table('bookings', function (Blueprint $table) {
            $columns = array_filter(
                ['actual_checkout_at', 'completed_at', 'reminder_sent_at', 'review_prompt_sent_at'],
                fn (string $col) => Schema::hasColumn('bookings', $col)
            );
            if (! empty($columns)) {
                $table->dropColumn($columns);
            }
        });
    }
};

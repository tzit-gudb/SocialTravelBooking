<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('services', function (Blueprint $table) {
            if (! Schema::hasColumn('services', 'latitude')) {
                $table->decimal('latitude', 10, 7)->nullable()->after('address');
            }
            if (! Schema::hasColumn('services', 'longitude')) {
                $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
            }
        });

        Schema::table('trip_itineraries', function (Blueprint $table) {
            if (! Schema::hasColumn('trip_itineraries', 'end_date')) {
                $table->date('end_date')->nullable()->after('start_date');
            }
            if (! Schema::hasColumn('trip_itineraries', 'members')) {
                $table->jsonb('members')->nullable()->after('preferences');
            }
            if (! Schema::hasColumn('trip_itineraries', 'clones_count')) {
                $table->unsignedInteger('clones_count')->default(0)->after('is_public')->index();
            }
            if (! Schema::hasColumn('trip_itineraries', 'cloned_from_id')) {
                $table->foreignId('cloned_from_id')->nullable()->after('clones_count')->constrained('trip_itineraries')->nullOnDelete();
            }
        });

        Schema::create('trip_expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('itinerary_id')->constrained('trip_itineraries')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title', 200);
            $table->string('category', 40)->default('food'); // food | stay | transport | ticket | shopping | other
            $table->unsignedBigInteger('amount_vnd')->default(0);
            $table->date('expense_date')->nullable();
            $table->unsignedSmallInteger('day_number')->nullable();
            $table->string('paid_by', 80); // member id or name
            $table->string('split_type', 20)->default('equal'); // equal | custom
            $table->jsonb('split_between')->nullable(); // array of member names/ids OR map {member: amount}
            $table->boolean('is_settled')->default(false);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['itinerary_id', 'expense_date'], 'idx_trip_expenses_itin_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trip_expenses');

        Schema::table('trip_itineraries', function (Blueprint $table) {
            if (Schema::hasColumn('trip_itineraries', 'cloned_from_id')) {
                $table->dropConstrainedForeignId('cloned_from_id');
            }
            $cols = array_values(array_filter(
                ['end_date', 'members', 'clones_count'],
                fn (string $c) => Schema::hasColumn('trip_itineraries', $c)
            ));
            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('services', function (Blueprint $table) {
            $cols = array_values(array_filter(
                ['latitude', 'longitude'],
                fn (string $c) => Schema::hasColumn('services', $c)
            ));
            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};

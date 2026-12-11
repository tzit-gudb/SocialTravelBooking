<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add AI summary columns to services
        Schema::table('services', function (Blueprint $table) {
            if (! Schema::hasColumn('services', 'ai_review_summary')) {
                $table->text('ai_review_summary')->nullable()->after('rating_avg');
            }
            if (! Schema::hasColumn('services', 'ai_summary_updated_at')) {
                $table->timestamp('ai_summary_updated_at')->nullable()->after('ai_review_summary');
            }
        });

        // 2. Extend reviews for AI-first aspect reviews while keeping legacy columns intact
        Schema::table('reviews', function (Blueprint $table) {
            $table->unsignedTinyInteger('rating')->nullable()->default(null)->change();
            if (! Schema::hasColumn('reviews', 'aspect_comments')) {
                $table->json('aspect_comments')->nullable()->after('content');
            }
            if (! Schema::hasColumn('reviews', 'ai_overall_score')) {
                $table->decimal('ai_overall_score', 3, 2)->nullable()->after('rating');
            }
            if (! Schema::hasColumn('reviews', 'ai_status')) {
                $table->string('ai_status', 20)->default('pending')->after('ai_overall_score');
            }
            if (! Schema::hasColumn('reviews', 'ai_analyzed_at')) {
                $table->timestamp('ai_analyzed_at')->nullable()->after('ai_status');
            }
            if (! Schema::hasColumn('reviews', 'is_hidden')) {
                $table->boolean('is_hidden')->default(false)->after('ai_analyzed_at');
                $table->index(['service_id', 'is_hidden']);
            }
        });

        // Backfill existing seeded/legacy reviews so their manual ratings remain intact
        DB::table('reviews')
            ->whereNotNull('rating')
            ->where('ai_status', 'pending')
            ->update(['ai_status' => 'legacy']);

        // 3. Per-review aspect sentiment results (from ABSA 4A Production model)
        Schema::create('review_aspect_sentiments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('review_id')->constrained('reviews')->cascadeOnDelete();
            $table->string('aspect', 32);
            $table->string('polarity', 16); // positive, neutral, negative
            $table->decimal('soft_score', 3, 2); // 1.00 - 5.00
            $table->decimal('confidence', 4, 3)->default(0.000);
            $table->decimal('prob_positive', 4, 3)->default(0.000);
            $table->decimal('prob_neutral', 4, 3)->default(0.000);
            $table->decimal('prob_negative', 4, 3)->default(0.000);
            $table->json('keywords')->nullable();
            $table->timestamps();

            $table->unique(['review_id', 'aspect']);
            $table->index(['aspect', 'polarity']);
        });

        // 4. Aggregated per-service aspect scores & cached AI summaries
        Schema::create('service_aspect_summaries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('service_id')->constrained('services')->cascadeOnDelete();
            $table->string('aspect', 32);
            $table->decimal('avg_score', 3, 2);
            $table->unsignedInteger('mention_count')->default(0);
            $table->unsignedInteger('positive_count')->default(0);
            $table->unsignedInteger('neutral_count')->default(0);
            $table->unsignedInteger('negative_count')->default(0);
            $table->json('top_keywords')->nullable();
            $table->text('ai_summary')->nullable();
            $table->unsignedInteger('summarized_mention_count')->default(0);
            $table->timestamp('summarized_at')->nullable();
            $table->timestamps();

            $table->unique(['service_id', 'aspect']);
            $table->index(['service_id', 'avg_score']);
        });

        // 5. Prepare content_reports for AI Auto-Moderation (nullable reporter_id + metadata)
        Schema::table('content_reports', function (Blueprint $table) {
            $table->unsignedBigInteger('reporter_id')->nullable()->change();
            if (! Schema::hasColumn('content_reports', 'source')) {
                $table->string('source', 20)->default('user')->after('status');
            }
            if (! Schema::hasColumn('content_reports', 'ai_label')) {
                $table->string('ai_label', 20)->nullable()->after('source');
            }
            if (! Schema::hasColumn('content_reports', 'ai_toxic_prob')) {
                $table->decimal('ai_toxic_prob', 4, 3)->nullable()->after('ai_label');
            }
        });
    }

    public function down(): void
    {
        Schema::table('content_reports', function (Blueprint $table) {
            $dropCols = array_values(array_filter(
                ['source', 'ai_label', 'ai_toxic_prob'],
                fn ($col) => Schema::hasColumn('content_reports', $col)
            ));
            if (! empty($dropCols)) {
                $table->dropColumn($dropCols);
            }
        });

        Schema::dropIfExists('service_aspect_summaries');
        Schema::dropIfExists('review_aspect_sentiments');

        Schema::table('reviews', function (Blueprint $table) {
            if (Schema::hasColumn('reviews', 'is_hidden')) {
                $table->dropIndex(['service_id', 'is_hidden']);
            }
            $dropCols = array_values(array_filter(
                ['aspect_comments', 'ai_overall_score', 'ai_status', 'ai_analyzed_at', 'is_hidden'],
                fn ($col) => Schema::hasColumn('reviews', $col)
            ));
            if (! empty($dropCols)) {
                $table->dropColumn($dropCols);
            }
        });

        Schema::table('services', function (Blueprint $table) {
            $dropCols = array_values(array_filter(
                ['ai_review_summary', 'ai_summary_updated_at'],
                fn ($col) => Schema::hasColumn('services', $col)
            ));
            if (! empty($dropCols)) {
                $table->dropColumn($dropCols);
            }
        });
    }
};

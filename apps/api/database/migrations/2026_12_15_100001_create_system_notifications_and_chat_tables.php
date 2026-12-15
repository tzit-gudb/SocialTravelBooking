<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('system_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('category', 32)->default('system'); // booking | coupon | moderation | system
            $table->string('type', 64); // booking_created, payment_paid, booking_completed, booking_cancelled, coupon_granted, report_resolved, content_moderated
            $table->string('title', 200);
            $table->text('body');
            $table->json('data')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'is_read', 'created_at'], 'sys_notif_user_read_created_idx');
            $table->index(['user_id', 'category', 'created_at'], 'sys_notif_user_cat_created_idx');
        });

        Schema::create('conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tourist_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('provider_id')->constrained('provider_profiles')->cascadeOnDelete();
            $table->foreignId('service_id')->nullable()->constrained('services')->nullOnDelete();
            $table->string('last_message_preview', 255)->nullable();
            $table->timestamp('last_message_at')->nullable();
            $table->unsignedSmallInteger('tourist_unread_count')->default(0);
            $table->unsignedSmallInteger('provider_unread_count')->default(0);
            $table->timestamps();

            $table->unique(['tourist_id', 'provider_id'], 'conversations_tourist_provider_unique');
            $table->index(['tourist_id', 'last_message_at'], 'conversations_tourist_last_idx');
            $table->index(['provider_id', 'last_message_at'], 'conversations_provider_last_idx');
        });

        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('conversations')->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->string('sender_role', 20); // tourist | provider
            $table->foreignId('service_id')->nullable()->constrained('services')->nullOnDelete();
            $table->text('content');
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['conversation_id', 'created_at'], 'messages_conv_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('messages');
        Schema::dropIfExists('conversations');
        Schema::dropIfExists('system_notifications');
    }
};

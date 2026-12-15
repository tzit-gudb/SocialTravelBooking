<?php

use App\Http\Controllers\Api\V1\Public\CatalogController;
use App\Http\Controllers\Api\V1\Tourist\AiTripPlannerController;
use App\Http\Controllers\Api\V1\Tourist\TouristBookingController;
use App\Http\Controllers\Api\V1\Tourist\TouristChatController;
use App\Http\Controllers\Api\V1\Tourist\TouristNotificationController;
use App\Http\Controllers\Api\V1\Tourist\TouristPaymentController;
use App\Http\Controllers\Api\V1\Tourist\TouristProfileController;
use App\Http\Controllers\Api\V1\Tourist\TouristReviewController;
use Illuminate\Support\Facades\Route;

// Tourist routes: /api/v1/tourist/...
Route::get('/ping', function () {
    return response()->json(['message' => 'Tourist module endpoints active']);
});

// ── Tourist Profile Endpoints ───────────────────────────────────
Route::get('/profile', [TouristProfileController::class, 'show']);
Route::put('/profile', [TouristProfileController::class, 'update']);

// ── Tourist Booking Engine Endpoints ────────────────────────────
Route::prefix('bookings')->group(function () {
    Route::get('/', [TouristBookingController::class, 'index']);
    Route::post('/preview', [TouristBookingController::class, 'preview']);
    Route::post('/', [TouristBookingController::class, 'store']);
    Route::get('/{id}', [TouristBookingController::class, 'show'])->whereNumber('id');
    Route::post('/{id}/cancel', [TouristBookingController::class, 'cancel'])->whereNumber('id');
    Route::post('/{id}/confirm-checkin', [TouristBookingController::class, 'confirmCheckIn'])->whereNumber('id');
    Route::post('/{id}/request-checkout', [TouristBookingController::class, 'requestCheckout'])->whereNumber('id');
    Route::post('/{id}/review', [TouristReviewController::class, 'store'])->whereNumber('id');
    Route::post('/{id}/payment/sepay', [TouristPaymentController::class, 'createSepayQr'])->whereNumber('id');
    Route::get('/{id}/payment/status', [TouristPaymentController::class, 'paymentStatus'])->whereNumber('id');
});

Route::get('/coupons', [CatalogController::class, 'coupons']);

// ── AI Trip Planner Endpoints (Gemini Function Calling + Hybrid Memory) ──
Route::prefix('ai')->group(function () {
    Route::post('/trip-planner', [AiTripPlannerController::class, 'chat'])->middleware('throttle:15,60');
    Route::get('/sessions', [AiTripPlannerController::class, 'sessions']);
    Route::get('/sessions/{id}', [AiTripPlannerController::class, 'showSession'])->whereNumber('id');
    Route::delete('/sessions/{id}', [AiTripPlannerController::class, 'destroySession'])->whereNumber('id');
});

// ── System Notifications (Bell) ─────────────────────────────────
Route::prefix('notifications')->group(function () {
    Route::get('/', [TouristNotificationController::class, 'index']);
    Route::get('/unread-count', [TouristNotificationController::class, 'unreadCount']);
    Route::post('/read-all', [TouristNotificationController::class, 'markAllRead']);
    Route::post('/{id}/read', [TouristNotificationController::class, 'markRead'])->whereNumber('id');
});

// ── Direct Messaging with Providers (Realtime Reverb) ───────────
Route::prefix('conversations')->group(function () {
    Route::get('/', [TouristChatController::class, 'index']);
    Route::post('/', [TouristChatController::class, 'open']);
    Route::get('/{id}/messages', [TouristChatController::class, 'messages'])->whereNumber('id');
    Route::post('/{id}/messages', [TouristChatController::class, 'send'])->whereNumber('id');
});

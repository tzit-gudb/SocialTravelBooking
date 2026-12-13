<?php

use App\Http\Controllers\Api\V1\TripPlanner\TripPlannerController;
use Illuminate\Support\Facades\Route;

// AI Map Trip Planner endpoints: /api/v1/trip-planner/...

// Public discovery & routing endpoints (hỗ trợ cả Guest khám phá bản đồ & xem lịch trình công khai)
Route::get('/meta', [TripPlannerController::class, 'meta']);
Route::get('/pois/search', [TripPlannerController::class, 'searchPois']);
Route::get('/public/{id}', [TripPlannerController::class, 'showPublic'])->whereNumber('id');
Route::post('/route-metrics', [TripPlannerController::class, 'routeMetrics'])->middleware('throttle:60,1');

// Authenticated Trip Planner Studio endpoints
Route::middleware('firebase.auth')->group(function () {
    Route::post('/parse', [TripPlannerController::class, 'parsePrompt'])->middleware('throttle:30,1');
    Route::post('/ai-generate', [TripPlannerController::class, 'aiGenerate'])->middleware('throttle:20,60');
    Route::post('/suggest-alternatives', [TripPlannerController::class, 'suggestAlternatives'])->middleware('throttle:40,1');

    Route::get('/itineraries', [TripPlannerController::class, 'index']);
    Route::post('/itineraries', [TripPlannerController::class, 'store']);
    Route::get('/itineraries/{id}', [TripPlannerController::class, 'show'])->whereNumber('id');
    Route::put('/itineraries/{id}', [TripPlannerController::class, 'update'])->whereNumber('id');
    Route::delete('/itineraries/{id}', [TripPlannerController::class, 'destroy'])->whereNumber('id');
    Route::post('/itineraries/{id}/recalculate-route', [TripPlannerController::class, 'recalculateRoute'])->whereNumber('id');
    Route::post('/itineraries/{id}/share', [TripPlannerController::class, 'share'])->whereNumber('id');
});

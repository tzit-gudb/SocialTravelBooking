<?php

use App\Http\Controllers\Api\V1\TripPlanner\TripPlannerController;
use Illuminate\Support\Facades\Route;

// AI Map Trip Planner endpoints: /api/v1/trip-planner/...

// Public discovery, POI search & routing endpoints
Route::get('/meta', [TripPlannerController::class, 'meta']);
Route::get('/pois/search', [TripPlannerController::class, 'searchPois']);
Route::get('/pois/map-pins', [TripPlannerController::class, 'mapPins']);
Route::get('/discover', [TripPlannerController::class, 'discover']);
Route::get('/public/{id}', [TripPlannerController::class, 'showPublic'])->whereNumber('id');
Route::post('/route-metrics', [TripPlannerController::class, 'routeMetrics'])->middleware('throttle:60,1');

// Authenticated Trip Planner endpoints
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
    Route::post('/itineraries/{id}/clone', [TripPlannerController::class, 'clonePublic'])->whereNumber('id');

    // Group Expense Tracker (Tab Chi tiêu)
    Route::get('/itineraries/{id}/expenses', [TripPlannerController::class, 'listExpenses'])->whereNumber('id');
    Route::put('/itineraries/{id}/members', [TripPlannerController::class, 'updateMembers'])->whereNumber('id');
    Route::post('/itineraries/{id}/expenses', [TripPlannerController::class, 'storeExpense'])->whereNumber('id');
    Route::put('/itineraries/{id}/expenses/{expenseId}', [TripPlannerController::class, 'updateExpense'])
        ->whereNumber('id')
        ->whereNumber('expenseId');
    Route::delete('/itineraries/{id}/expenses/{expenseId}', [TripPlannerController::class, 'destroyExpense'])
        ->whereNumber('id')
        ->whereNumber('expenseId');
});

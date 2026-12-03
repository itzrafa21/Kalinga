<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('organization.login');
});
Route::get('/organization/login', function () {
    return view('organization.login');
});
Route::get('/organization/dashboard', function () {
    return view('organization.dashboard');
});
Route::get('/organization/register', function () {
    return view('organization.register');
});
Route::get('/', function () {
    return view('organization.login');
});
Route::get('/missions/create', function () {
    return view('missions.create');
});
Route::get('/missions/donation-details', function () {
    return view('missions.donation-details');
});
// Edit mission page
Route::get('/missions/edit', function () {
    return view('missions.edit');
});
Route::get('/organization/profile', function () {
    return view('organization.profile');
});
Route::get('/organization/users', function () {
    return view('organization.users');
});
Route::get('/organization/users/logs', function () {
    return view('organization.user-logs');
});
Route::get('/missions/history', function () {
    return view('missions.history'); // ✅ This loads resources/views/missions/history.blade.php
});
Route::get('/organization/volunteers', function () {
    return view('organization.volunteers');
});
Route::get('/donation', function () {
    return view('organization.donation');
});
Route::get('/donation/settlements', function () {
    return view('organization.settlements');
});
Route::get('/donation/settlements/request', function () {
    return view('organization.settlement-request');
});
Route::get('/donation/settlements/{settlementId}', function (string $settlementId) {
    return view('organization.settlement-detail', ['settlementId' => $settlementId]);
})->where('settlementId', '[^/]+');
Route::get('/donation/campaigns/create', function () {
    return view('organization.campaign-form');
});
Route::get('/donation/campaigns/history', function () {
    return view('organization.campaign-history');
});
Route::get('/donation/campaigns/{campaignId}/edit', function (string $campaignId) {
    return view('organization.campaign-form', ['campaignId' => $campaignId]);
})->where('campaignId', '[^/]+');
Route::get('/donation/campaigns/{campaignId}', function (string $campaignId) {
    return view('organization.campaign-details', ['campaignId' => $campaignId]);
})->where('campaignId', '[^/]+');

Route::get('/donations/success', [\App\Http\Controllers\DonationReturnController::class, 'success']);
Route::get('/donations/cancel', [\App\Http\Controllers\DonationReturnController::class, 'cancel']);
Route::get('/donate/{campaignId}', function (string $campaignId) {
    return view('donations.donate', ['campaignId' => $campaignId]);
})->where('campaignId', '[^/]+');
Route::redirect('/settings', '/organization/dashboard');
Route::redirect('/organization/settings', '/organization/dashboard');
Route::get('/admin/login', function () {
    return view('admin.login');
});
Route::get('/admin/dashboard', function () {
    return view('admin.dashboard');
});
Route::get('/admin/settlements', function () {
    return view('admin.settlements');
});
Route::get('/admin/settlements/{settlementId}', function (string $settlementId) {
    return view('admin.settlement-review', ['settlementId' => $settlementId]);
})->where('settlementId', '[^/]+');
Route::get('/admin/organizations/{orgId}', function (string $orgId) {
    return view('admin.organization-details', ['orgId' => $orgId]);
})->where('orgId', '[^/]+');
Route::get('/admin/missions/{missionId}', function (string $missionId) {
    return view('admin.mission-details', ['missionId' => $missionId]);
})->where('missionId', '[^/]+');
Route::get('/admin/volunteers/{volunteerId}', function (string $volunteerId) {
    return view('admin.volunteer-details', ['volunteerId' => $volunteerId]);
})->where('volunteerId', '[^/]+');
Route::get('/admin/campaigns/{campaignId}', function (string $campaignId) {
    return view('admin.campaign-details', ['campaignId' => $campaignId]);
})->where('campaignId', '[^/]+');
Route::get('/admin/config', function () {
    return view('admin.config');
});
Route::get('/admin/hotlines', function () {
    return view('admin.hotlines');
});
Route::get('/establishments/manage', function () {
    return view('establishments.manage');
})->middleware('auth');
Route::get('/missions/details', function () {
    return view('missions.details');
});
Route::get('/organization/volunteers/details', function () {
    return view('organization.volunteer-details');
});
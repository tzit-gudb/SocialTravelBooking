<?php

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

/*
|--------------------------------------------------------------------------
| Broadcast Channels — Private Channel Authorization
|--------------------------------------------------------------------------
| Toàn bộ kênh nội bộ (Admin, Provider, User) bắt buộc xác thực qua
| PrivateChannel kết hợp Firebase/Sanctum Bearer token tại /api/v1/broadcasting/auth.
*/

Broadcast::channel('App.Models.User.{id}', function (User $user, int $id): bool {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('admin.operations', function (User $user): bool {
    return $user->role === UserRole::Admin->value;
});

Broadcast::channel('provider.{providerId}', function (User $user, int $providerId): bool {
    if ($user->role === UserRole::Admin->value) {
        return true;
    }

    return $user->providerProfile()
        ->where('id', $providerId)
        ->exists();
});

Broadcast::channel('user.{userId}', function (User $user, int $userId): bool {
    return (int) $user->id === (int) $userId;
});

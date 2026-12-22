<?php

namespace App\Http\Middleware;

use App\Models\Device;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveDevice
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user === null) {
            return response()->json(['message' => 'Sesi berakhir. Silakan masuk lagi.'], 401);
        }

        if (Device::schemaReady()) {
            $token = $user->currentAccessToken();
            $deviceId = $token instanceof Model ? $token->getAttribute('device_id') : null;

            if (is_string($deviceId) && $deviceId !== '') {
                $device = Device::query()->find($deviceId);

                if ($device !== null && $device->store_id === $user->store_id) {
                    if ($device->status === Device::STATUS_INACTIVE) {
                        return response()->json([
                            'message' => 'Perangkat dinonaktifkan, hubungi pemilik.',
                            'code' => 'device_disabled',
                        ], 423);
                    }

                    $now = now();
                    if ($device->last_active_at === null || $device->last_active_at->lt($now->copy()->subMinute())) {
                        $device->forceFill(['last_active_at' => $now])->saveQuietly();
                    }
                }
            }
        }

        $now = now();
        if ($user->last_active_at === null || $user->last_active_at->lt($now->copy()->subMinute())) {
            $user->forceFill(['last_active_at' => $now])->saveQuietly();
        }

        return $next($request);
    }
}

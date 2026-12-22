<?php

use App\Http\Middleware\EnsureActiveDevice;
use App\Http\Middleware\EnsureActiveUser;
use App\Http\Middleware\EnsureRole;
use App\Http\Middleware\EnsureStoreAccess;
use App\Http\Middleware\RenewTokenExpiry;
use App\Models\Device;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'active' => EnsureActiveUser::class,
            'device' => EnsureActiveDevice::class,
            'store.scope' => EnsureStoreAccess::class,
            'token.renew' => RenewTokenExpiry::class,
            'role' => EnsureRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (AuthenticationException $exception, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            $clientId = $request->header('X-Device-Id');
            if (! is_string($clientId) || trim($clientId) === '' || ! Device::schemaReady()) {
                return null;
            }

            $clientId = trim($clientId);
            $hasActive = Device::query()
                ->where('client_id', $clientId)
                ->where('status', Device::STATUS_ACTIVE)
                ->exists();

            if ($hasActive) {
                return null;
            }

            $hasInactive = Device::query()
                ->where('client_id', $clientId)
                ->where('status', Device::STATUS_INACTIVE)
                ->exists();

            if ($hasInactive) {
                return response()->json([
                    'message' => 'Perangkat dinonaktifkan, hubungi pemilik.',
                    'code' => 'device_disabled',
                ], 423);
            }

            return null;
        });
    })->create();

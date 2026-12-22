<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ChangePasswordRequest;
use App\Http\Requests\Api\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\Device;
use App\Models\User;
use App\Support\TokenLifetime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function __construct(private readonly TokenLifetime $tokenLifetime)
    {
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();
        $email = strtolower(trim((string) $data['email']));

        $user = User::query()->where('email', $email)->first();

        // Pesan sama untuk email tidak dikenal dan password salah.
        if ($user === null || ! Hash::check((string) $data['password'], (string) $user->password)) {
            return response()->json([
                'message' => 'Email atau kata sandi salah.',
            ], 401);
        }

        if ($user->status === User::STATUS_INACTIVE) {
            return response()->json([
                'message' => 'Akun Anda nonaktif. Hubungi pemilik toko.',
            ], 403);
        }

        if ($user->store_id === null) {
            return response()->json([
                'message' => 'Akun Anda belum terhubung ke toko.',
            ], 403);
        }

        $deviceSchemaReady = Device::schemaReady();
        $clientId = trim((string) ($data['device_id'] ?? ''));
        $device = null;

        if ($deviceSchemaReady && $clientId !== '') {
            $device = Device::findByClientId($user->store_id, $clientId);

            if ($device !== null && $device->status === Device::STATUS_INACTIVE) {
                return response()->json([
                    'message' => 'Perangkat dinonaktifkan, hubungi pemilik.',
                    'code' => 'device_disabled',
                ], 423);
            }
        }

        $user->forceFill([
            'last_active_at' => now(),
            'status' => User::STATUS_ACTIVE,
        ])->save();

        $deviceName = trim((string) ($data['device_name'] ?? ''));
        $deviceType = (string) ($data['device_type'] ?? Device::TYPE_DESKTOP);
        $deviceOs = isset($data['device_os']) ? trim((string) $data['device_os']) : null;
        $deviceBrowser = isset($data['device_browser']) ? trim((string) $data['device_browser']) : null;

        if ($deviceSchemaReady && $clientId !== '') {
            if ($device === null) {
                $device = new Device([
                    'store_id' => $user->store_id,
                    'client_id' => $clientId,
                    'name' => $deviceName !== '' ? $deviceName : $this->defaultDeviceName($deviceType, $deviceOs, $deviceBrowser),
                    'type' => in_array($deviceType, Device::TYPES, true) ? $deviceType : Device::TYPE_DESKTOP,
                    'os' => $deviceOs !== '' ? $deviceOs : null,
                    'browser' => $deviceBrowser !== '' ? $deviceBrowser : null,
                    'status' => Device::STATUS_ACTIVE,
                ]);
            } else {
                if (in_array($deviceType, Device::TYPES, true)) {
                    $device->type = $deviceType;
                }
                if ($deviceOs !== null && $deviceOs !== '') {
                    $device->os = $deviceOs;
                }
                if ($deviceBrowser !== null && $deviceBrowser !== '') {
                    $device->browser = $deviceBrowser;
                }
            }

            $device->user_id = $user->id;
            $device->last_active_at = now();
            $device->save();
        }

        $tokenName = $device !== null
            ? $device->name
            : ($deviceName !== '' ? $deviceName : 'web');
        $expiresAt = $this->tokenLifetime->expiresAt();
        $newToken = $user->createToken($tokenName, ['*'], $expiresAt);

        if ($device !== null) {
            $newToken->accessToken->forceFill(['device_id' => $device->id])->save();
        }

        $token = $newToken->plainTextToken;
        $user->load('store');

        return response()->json([
            'data' => [
                'token' => $token,
                'token_type' => 'Bearer',
                'token_expires_at' => $expiresAt->toIso8601String(),
                'user' => new UserResource($user),
                'store' => $this->storePayload($user),
            ],
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->load('store');

        return response()->json([
            'data' => [
                'user' => new UserResource($user),
                'store' => $this->storePayload($user),
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->user()->currentAccessToken();

        if ($token !== null) {
            $token->delete();
        }

        return response()->json(['message' => 'Berhasil keluar.']);
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $currentToken = $user->currentAccessToken();

        DB::transaction(function () use ($user, $data, $currentToken) {
            $user->forceFill(['password' => $data['password']])->save();

            $otherTokens = $user->tokens();
            if ($currentToken instanceof PersonalAccessToken && $currentToken->exists) {
                $otherTokens->whereKeyNot($currentToken->getKey());
            }
            $otherTokens->delete();
        });

        return response()->json([
            'message' => 'Kata sandi berhasil diperbarui. Sesi di perangkat lain telah dikeluarkan.',
        ]);
    }

    private function defaultDeviceName(string $type, ?string $os, ?string $browser): string
    {
        $typeLabel = match ($type) {
            Device::TYPE_TABLET => 'Tablet',
            Device::TYPE_PHONE => 'Ponsel',
            Device::TYPE_PRINTER => 'Printer',
            default => 'Komputer',
        };

        $os = $os !== null ? trim($os) : '';
        $browser = $browser !== null ? trim($browser) : '';

        if ($browser !== '' && $os !== '') {
            $name = "{$browser} di {$os}";
        } elseif ($browser !== '') {
            $name = "{$browser} ({$typeLabel})";
        } elseif ($os !== '') {
            $name = "{$typeLabel} {$os}";
        } else {
            $name = "{$typeLabel} Kasir";
        }

        return mb_substr($name, 0, 100);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function storePayload(User $user): ?array
    {
        $store = $user->store;

        if ($store === null) {
            return null;
        }

        return [
            'id' => $store->id,
            'name' => $store->name,
            'address' => $store->address,
            'phone' => $store->phone,
            'logo_url' => $store->logo_url,
            'plan' => $store->plan,
            'receipt_width' => $store->receipt_width,
            'timezone' => $store->timezone,
            'catalog_slug' => $store->catalog_slug,
            'catalog_whatsapp_number' => $store->catalog_whatsapp_number,
            'catalog_active' => (bool) $store->catalog_active,
        ];
    }
}

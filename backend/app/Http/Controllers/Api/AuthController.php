<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ChangePasswordRequest;
use App\Http\Requests\Api\LoginRequest;
use App\Http\Requests\Api\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\Device;
use App\Models\Store;
use App\Models\User;
use App\Notifications\VerifyEmailNotification;
use App\Support\TokenLifetime;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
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

        [$token, $expiresAt] = $this->issueToken($user, $device, $data);
        $user->load('store');

        return response()->json([
            'data' => $this->authPayload($user, $token, $expiresAt),
        ]);
    }

    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();
        $email = strtolower(trim((string) $data['email']));
        $deviceSchemaReady = Device::schemaReady();
        $clientId = trim((string) ($data['device_id'] ?? ''));

        try {
            [$user, $token, $expiresAt] = $this->createRegisteredAccount($data, $email, $deviceSchemaReady, $clientId);
        } catch (UniqueConstraintViolationException) {
            // Dua pendaftaran bersamaan dengan email sama: indeks unik menolak yang kedua.
            throw ValidationException::withMessages([
                'email' => 'Email sudah terdaftar. Gunakan email lain atau masuk ke akun Anda.',
            ]);
        }

        // Verifikasi tidak memblokir; kegagalan kirim email tidak membatalkan pendaftaran.
        try {
            $user->notify(new VerifyEmailNotification);
        } catch (\Throwable $exception) {
            report($exception);
        }

        $user->load('store');

        return response()->json([
            'data' => $this->authPayload($user, $token, $expiresAt),
        ], 201);
    }

    /**
     * Satu transaksi: toko (slug katalog unik + satuan dasar lewat event model),
     * owner, perangkat, dan token.
     *
     * @return array{0: User, 1: string, 2: Carbon}
     */
    private function createRegisteredAccount(array $data, string $email, bool $deviceSchemaReady, string $clientId): array
    {
        return DB::transaction(function () use ($data, $email, $deviceSchemaReady, $clientId) {
            $store = Store::create([
                'name' => trim((string) $data['store_name']),
                'timezone' => 'Asia/Jakarta',
            ]);

            $user = User::create([
                'store_id' => $store->id,
                'name' => trim((string) $data['name']),
                'email' => $email,
                'password' => $data['password'],
                'role' => User::ROLE_OWNER,
                'status' => User::STATUS_ACTIVE,
                'last_active_at' => now(),
            ]);

            $device = $deviceSchemaReady && $clientId !== ''
                ? $this->createDevice($user, $data)
                : null;

            [$token, $expiresAt] = $this->issueToken($user, $device, $data);

            return [$user, $token, $expiresAt];
        });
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

    private function createDevice(User $user, array $data): Device
    {
        $deviceName = trim((string) ($data['device_name'] ?? ''));
        $deviceType = (string) ($data['device_type'] ?? Device::TYPE_DESKTOP);
        $deviceOs = isset($data['device_os']) ? trim((string) $data['device_os']) : null;
        $deviceBrowser = isset($data['device_browser']) ? trim((string) $data['device_browser']) : null;
        $type = in_array($deviceType, Device::TYPES, true) ? $deviceType : Device::TYPE_DESKTOP;

        $device = new Device([
            'store_id' => $user->store_id,
            'client_id' => trim((string) ($data['device_id'] ?? '')),
            'name' => $deviceName !== ''
                ? $deviceName
                : $this->defaultDeviceName($type, $deviceOs, $deviceBrowser),
            'type' => $type,
            'os' => $deviceOs !== null && $deviceOs !== '' ? $deviceOs : null,
            'browser' => $deviceBrowser !== null && $deviceBrowser !== '' ? $deviceBrowser : null,
            'user_id' => $user->id,
            'status' => Device::STATUS_ACTIVE,
            'last_active_at' => now(),
        ]);
        $device->save();

        return $device;
    }

    /**
     * @return array{0: string, 1: Carbon}
     */
    private function issueToken(User $user, ?Device $device, array $data): array
    {
        $deviceName = trim((string) ($data['device_name'] ?? ''));
        $tokenName = $device !== null
            ? $device->name
            : ($deviceName !== '' ? $deviceName : 'web');
        $expiresAt = $this->tokenLifetime->expiresAt();
        $newToken = $user->createToken($tokenName, ['*'], $expiresAt);

        if ($device !== null) {
            $newToken->accessToken->forceFill(['device_id' => $device->id])->save();
        }

        return [$newToken->plainTextToken, $expiresAt];
    }

    /**
     * @return array<string, mixed>
     */
    private function authPayload(User $user, string $token, Carbon $expiresAt): array
    {
        return [
            'token' => $token,
            'token_type' => 'Bearer',
            'token_expires_at' => $expiresAt->toIso8601String(),
            'user' => new UserResource($user),
            'store' => $this->storePayload($user),
        ];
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

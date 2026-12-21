<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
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

        $user->forceFill([
            'last_active_at' => now(),
            'status' => User::STATUS_ACTIVE,
        ])->save();

        $deviceName = trim((string) ($data['device_name'] ?? 'web')) ?: 'web';
        $token = $user->createToken($deviceName)->plainTextToken;
        $user->load('store');

        return response()->json([
            'data' => [
                'token' => $token,
                'token_type' => 'Bearer',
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

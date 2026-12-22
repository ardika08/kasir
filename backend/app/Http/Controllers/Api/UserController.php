<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ResetUserPasswordRequest;
use App\Http\Requests\Api\StoreUserRequest;
use App\Http\Requests\Api\UpdateUserRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $owner = $request->user();
        $keyword = trim((string) $request->query('q', ''));
        $role = $request->query('role');
        $status = $request->query('status');

        $query = User::query()->where('store_id', $owner->store_id);

        if ($keyword !== '') {
            $query->where(function ($query) use ($keyword) {
                $query->whereLike('name', "%{$keyword}%")
                    ->orWhereLike('email', "%{$keyword}%")
                    ->orWhereLike('phone', "%{$keyword}%");
            });
        }

        if (is_string($role) && $role !== '' && $role !== 'all') {
            $query->where('role', $role);
        }

        if (is_string($status) && $status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }

        $users = $query
            ->orderByRaw("CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'cashier' THEN 2 ELSE 3 END")
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => UserResource::collection($users),
            'meta' => ['count' => $users->count()],
        ]);
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $owner = $request->user();
        $data = $request->validated();

        $user = User::create([
            'store_id' => $owner->store_id,
            'name' => trim((string) $data['name']),
            'email' => strtolower(trim((string) $data['email'])),
            // Karyawan dibuat & diverifikasi oleh pemilik toko, bukan lewat pendaftaran mandiri.
            'email_verified_at' => now(),
            'phone' => isset($data['phone']) ? trim((string) $data['phone']) : null,
            'password' => $data['password'],
            'role' => $data['role'],
            'status' => 'invited',
        ]);

        return (new UserResource($user))
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateUserRequest $request, string $user): UserResource
    {
        $owner = $request->user();
        $target = $this->findStoreUser($owner->store_id, $user);
        $data = $request->validated();

        if (array_key_exists('role', $data) && $data['role'] !== $target->role) {
            $this->ensureNotLastActiveOwner($target, $data['role']);
        }

        foreach (['name', 'phone', 'role'] as $field) {
            if (array_key_exists($field, $data)) {
                $target->{$field} = $field === 'name' ? trim((string) $data[$field]) : $data[$field];
            }
        }

        $target->save();

        return new UserResource($target->fresh());
    }

    public function deactivate(Request $request, string $user): UserResource
    {
        $owner = $request->user();
        $target = $this->findStoreUser($owner->store_id, $user);

        if ($target->status === User::STATUS_INACTIVE) {
            return new UserResource($target);
        }

        $this->ensureNotLastActiveOwner($target, null);

        DB::transaction(function () use ($target) {
            $target->status = User::STATUS_INACTIVE;
            $target->save();
            $target->tokens()->delete();
        });

        return new UserResource($target->fresh());
    }

    public function activate(Request $request, string $user): UserResource
    {
        $owner = $request->user();
        $target = $this->findStoreUser($owner->store_id, $user);

        if ($target->status !== User::STATUS_ACTIVE) {
            $target->status = User::STATUS_ACTIVE;
            $target->save();
        }

        return new UserResource($target->fresh());
    }

    public function resetPassword(ResetUserPasswordRequest $request, string $user): JsonResponse
    {
        $owner = $request->user();
        $target = $this->findStoreUser($owner->store_id, $user);
        $data = $request->validated();

        DB::transaction(function () use ($target, $data) {
            $target->password = $data['password'];
            $target->save();
            $target->tokens()->delete();
        });

        return response()->json([
            'message' => 'Kata sandi berhasil diatur ulang. Pengguna perlu masuk lagi.',
        ]);
    }

    private function findStoreUser(string $storeId, string $id): User
    {
        $target = User::query()
            ->where('store_id', $storeId)
            ->whereKey($id)
            ->first();

        if ($target === null) {
            abort(404, 'Pengguna tidak ditemukan.');
        }

        return $target;
    }

    /**
     * Tolak demosi/nonaktifkan pemilik aktif terakhir di toko.
     */
    private function ensureNotLastActiveOwner(User $target, ?string $nextRole): void
    {
        $isDemotion = $nextRole !== null && $nextRole !== User::ROLE_OWNER;
        $isDeactivation = $nextRole === null;

        if ($target->role !== User::ROLE_OWNER || $target->status !== User::STATUS_ACTIVE) {
            return;
        }

        if (! $isDemotion && ! $isDeactivation) {
            return;
        }

        $activeOwners = User::query()
            ->where('store_id', $target->store_id)
            ->where('role', User::ROLE_OWNER)
            ->where('status', User::STATUS_ACTIVE)
            ->count();

        if ($activeOwners <= 1) {
            $message = $isDemotion
                ? 'Pemilik aktif terakhir tidak dapat diturunkan perannya.'
                : 'Pemilik aktif terakhir tidak dapat dinonaktifkan.';

            throw ValidationException::withMessages([
                $isDemotion ? 'role' : 'status' => $message,
            ]);
        }
    }
}

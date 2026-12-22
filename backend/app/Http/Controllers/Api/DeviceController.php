<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\UpdateDeviceRequest;
use App\Http\Resources\DeviceResource;
use App\Models\Device;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DeviceController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $owner = $request->user();

        $devices = Device::query()
            ->with('user')
            ->where('store_id', $owner->store_id)
            ->orderByRaw("CASE status WHEN 'active' THEN 0 ELSE 1 END")
            ->orderByDesc('last_active_at')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => DeviceResource::collection($devices),
            'meta' => ['count' => $devices->count()],
        ]);
    }

    public function update(UpdateDeviceRequest $request, string $device): DeviceResource
    {
        $owner = $request->user();
        $target = $this->findStoreDevice($owner->store_id, $device);
        $data = $request->validated();

        if (array_key_exists('name', $data)) {
            $target->name = trim((string) $data['name']);
        }

        if (array_key_exists('user_id', $data)) {
            $target->user_id = $data['user_id'];
        }

        $target->save();

        return new DeviceResource($target->fresh('user'));
    }

    public function deactivate(Request $request, string $device): DeviceResource
    {
        $owner = $request->user();
        $target = $this->findStoreDevice($owner->store_id, $device);

        if ($this->isCurrentDevice($request, $target)) {
            throw ValidationException::withMessages([
                'status' => 'Anda tidak dapat menonaktifkan perangkat yang sedang Anda pakai.',
            ]);
        }

        if ($target->status === Device::STATUS_INACTIVE) {
            return new DeviceResource($target->fresh('user'));
        }

        DB::transaction(function () use ($target) {
            $target->status = Device::STATUS_INACTIVE;
            $target->save();
            $this->revokeTokens($target);
        });

        return new DeviceResource($target->fresh('user'));
    }

    public function activate(Request $request, string $device): DeviceResource
    {
        $owner = $request->user();
        $target = $this->findStoreDevice($owner->store_id, $device);

        if ($target->status !== Device::STATUS_ACTIVE) {
            $target->status = Device::STATUS_ACTIVE;
            $target->save();
        }

        return new DeviceResource($target->fresh('user'));
    }

    public function destroy(Request $request, string $device): JsonResponse
    {
        $owner = $request->user();
        $target = $this->findStoreDevice($owner->store_id, $device);

        if ($this->isCurrentDevice($request, $target)) {
            throw ValidationException::withMessages([
                'device' => 'Anda tidak dapat menghapus perangkat yang sedang Anda pakai.',
            ]);
        }

        if ($this->hasActiveTokens($target)) {
            throw ValidationException::withMessages([
                'device' => 'Perangkat masih dipakai. Nonaktifkan perangkat terlebih dahulu sebelum menghapusnya.',
            ]);
        }

        DB::transaction(function () use ($target) {
            $this->revokeTokens($target);
            $target->delete();
        });

        return response()->json([
            'message' => 'Perangkat berhasil dihapus.',
        ]);
    }

    private function findStoreDevice(string $storeId, string $id): Device
    {
        $device = Device::query()
            ->where('store_id', $storeId)
            ->whereKey($id)
            ->first();

        if ($device === null) {
            abort(404, 'Perangkat tidak ditemukan.');
        }

        return $device;
    }

    private function isCurrentDevice(Request $request, Device $device): bool
    {
        $token = $request->user()?->currentAccessToken();
        $tokenDeviceId = $token instanceof Model ? $token->getAttribute('device_id') : null;

        if (is_string($tokenDeviceId) && $tokenDeviceId !== '') {
            return $tokenDeviceId === $device->id;
        }

        $headerClientId = $request->header('X-Device-Id');

        return is_string($headerClientId) && $headerClientId !== '' && $headerClientId === $device->client_id;
    }

    private function hasActiveTokens(Device $device): bool
    {
        if (! Device::schemaReady()) {
            return false;
        }

        return DB::table('personal_access_tokens')
            ->where('device_id', $device->id)
            ->exists();
    }

    private function revokeTokens(Device $device): void
    {
        if (! Device::schemaReady()) {
            return;
        }

        DB::table('personal_access_tokens')
            ->where('device_id', $device->id)
            ->delete();
    }
}

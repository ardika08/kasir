<?php

namespace App\Http\Resources;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Device
 */
class DeviceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $currentToken = $request->user()?->currentAccessToken();
        $currentDeviceId = $currentToken instanceof Model
            ? $currentToken->getAttribute('device_id')
            : null;
        $headerClientId = $request->header('X-Device-Id');

        $isCurrent = is_string($currentDeviceId) && $currentDeviceId !== ''
            ? $this->id === $currentDeviceId
            : (is_string($headerClientId) && $headerClientId !== '' && $this->client_id === $headerClientId);

        return [
            'id' => $this->id,
            'store_id' => $this->store_id,
            'name' => $this->name,
            'type' => $this->type,
            'os' => $this->os,
            'browser' => $this->browser,
            'status' => $this->status,
            'user_id' => $this->user_id,
            'user' => $this->user === null ? null : [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'role' => $this->user->role,
                'status' => $this->user->status,
            ],
            'last_active_at' => $this->last_active_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'is_current' => $isCurrent,
        ];
    }
}

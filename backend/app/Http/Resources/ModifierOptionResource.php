<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\ModifierOption
 */
class ModifierOptionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'modifier_group_id' => $this->modifier_group_id,
            'name' => $this->name,
            'price' => (float) $this->price,
            'is_available' => (bool) $this->is_available,
            'sort_order' => (int) $this->sort_order,
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

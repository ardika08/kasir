<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\ModifierGroup
 */
class ModifierGroupResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'store_id' => $this->store_id,
            'name' => $this->name,
            'min_select' => (int) $this->min_select,
            'max_select' => (int) $this->max_select,
            'sort_order' => (int) $this->sort_order,
            'is_sample' => (bool) $this->is_sample,
            'options' => $this->whenLoaded(
                'options',
                fn () => ModifierOptionResource::collection($this->options)->resolve($request),
            ),
            'product_ids' => $this->whenLoaded(
                'products',
                fn () => $this->products->pluck('id')->values()->all(),
            ),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
        ];
    }
}

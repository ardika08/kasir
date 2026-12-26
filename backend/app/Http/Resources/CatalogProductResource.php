<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Product
 */
class CatalogProductResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'sku' => $this->sku,
            'price' => (float) $this->price,
            'available' => (float) $this->stock > 0,
            'unit_name' => $this->whenLoaded('unit', fn () => $this->unit?->name),
            'unit_abbreviation' => $this->whenLoaded('unit', fn () => $this->unit?->abbreviation),
            'image_url' => $this->image_url,
            'description' => $this->catalog_description,
            'is_featured' => (bool) ($this->catalog_is_featured ?? false),
            'sort_order' => (int) ($this->catalog_sort_order ?? 0),
            'modifier_groups' => $this->whenLoaded('modifierGroups', fn () => $this->modifierGroups
                ->map(fn ($group) => [
                    'id' => $group->id,
                    'name' => $group->name,
                    'min_select' => (int) $group->min_select,
                    'max_select' => (int) $group->max_select,
                    'sort_order' => (int) ($group->pivot?->sort_order ?? $group->sort_order),
                    'options' => $group->options->map(fn ($option) => [
                        'id' => $option->id,
                        'name' => $option->name,
                        'price' => (float) $option->price,
                        'is_available' => (bool) $option->is_available,
                        'sort_order' => (int) $option->sort_order,
                    ])->values()->all(),
                ])
                ->values()
                ->all()),
        ];
    }
}

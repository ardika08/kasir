<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Product
 */
class ProductResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'store_id' => $this->store_id,
            'unit_id' => $this->unit_id,
            'unit_name' => $this->whenLoaded('unit', fn () => $this->unit?->name),
            'unit_abbreviation' => $this->whenLoaded('unit', fn () => $this->unit?->abbreviation),
            'category_id' => $this->category_id,
            'category_name' => $this->whenLoaded('productCategory', fn () => $this->productCategory?->name),
            // Teks kategori lama (sebelum ada tabel kategori); hanya untuk klien lama.
            'category' => $this->category,
            'supplier_id' => $this->supplier_id,
            'supplier_name' => $this->whenLoaded('supplier', fn () => $this->supplier?->name),
            'name' => $this->name,
            'sku' => $this->sku,
            'barcode' => $this->barcode,
            'price' => (float) $this->price,
            'cost_price' => (float) $this->cost_price,
            'stock' => (float) $this->stock,
            'min_stock' => $this->min_stock,
            'image_url' => $this->image_url,
            'is_active' => $this->is_active,
            'is_sample' => $this->is_sample,
            // Grup pilihan (topping) yang ditempel, urut sesuai urutan di produk.
            'modifier_group_ids' => $this->whenLoaded(
                'modifierGroups',
                fn () => $this->modifierGroups->pluck('id')->values()->all(),
            ),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
        ];
    }
}

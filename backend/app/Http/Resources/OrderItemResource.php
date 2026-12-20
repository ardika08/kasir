<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\OrderItem
 */
class OrderItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'name' => $this->name,
            'sku' => $this->sku,
            'unit' => $this->unit,
            'image_url' => $this->image_url,
            'price' => (float) $this->price,
            'qty' => (float) $this->quantity,
            'subtotal' => (float) $this->subtotal,
        ];
    }
}

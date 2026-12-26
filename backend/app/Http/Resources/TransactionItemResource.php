<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\TransactionItem
 */
class TransactionItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'product_name' => $this->product_name,
            'sku' => $this->sku,
            'unit_name' => $this->unit_name,
            'qty' => (float) $this->qty,
            'unit_price' => (float) $this->unit_price,
            'gross_amount' => (float) $this->gross_amount,
            'discount_type' => $this->discount_type,
            'discount_value' => $this->discount_value !== null ? (float) $this->discount_value : null,
            'discount_amount' => (float) $this->discount_amount,
            'subtotal' => (float) $this->subtotal,
            // Pilihan produk (topping). unit_price = base_unit_price + modifiers_total.
            'base_unit_price' => $this->base_unit_price !== null ? (float) $this->base_unit_price : null,
            'modifiers' => \App\Support\ModifierSnapshot::forResponse($this->modifiers),
            'modifiers_total' => (float) ($this->modifiers_total ?? 0),
        ];
    }
}

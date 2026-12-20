<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\OpenBill
 */
class OpenBillResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'store_id' => $this->store_id,
            'user_id' => $this->user_id,
            'customer_name' => $this->customer_name,
            'subtotal' => (float) $this->subtotal,
            'item_discount_total' => (float) $this->item_discount_total,
            'order_discount_amount' => round((float) $this->discount_total - (float) $this->item_discount_total, 2),
            'order_discount_type' => $this->order_discount_type,
            'order_discount_value' => $this->order_discount_value !== null ? (float) $this->order_discount_value : null,
            'discount_total' => (float) $this->discount_total,
            'total' => (float) $this->total,
            'status' => $this->status,
            'completed_transaction_id' => $this->completed_transaction_id,
            'is_sample' => $this->is_sample,
            'item_count' => (float) ($this->items_sum_qty ?? $this->items->sum('qty')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
            'items' => OpenBillItemResource::collection($this->whenLoaded('items')),
            'completed_transaction' => new TransactionResource($this->whenLoaded('completedTransaction')),
        ];
    }
}

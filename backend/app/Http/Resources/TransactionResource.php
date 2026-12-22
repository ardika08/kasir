<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Transaction
 */
class TransactionResource extends JsonResource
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
            'cashier_name' => $this->cashier_name,
            'transaction_number' => $this->transaction_number,
            'subtotal' => (float) $this->subtotal,
            'item_discount_total' => (float) $this->item_discount_total,
            'order_discount_amount' => round((float) $this->discount_total - (float) $this->item_discount_total, 2),
            'order_discount_type' => $this->order_discount_type,
            'order_discount_value' => $this->order_discount_value !== null ? (float) $this->order_discount_value : null,
            'discount_total' => (float) $this->discount_total,
            'total' => (float) $this->total,
            'paid_total' => (float) $this->paid_total,
            'change_total' => (float) $this->change_total,
            'status' => $this->status,
            'voided_at' => $this->voided_at?->toIso8601String(),
            'voided_by' => $this->voided_by,
            'voided_by_name' => $this->whenLoaded(
                'voidedBy',
                fn () => $this->voidedBy?->name,
            ),
            'void_reason' => $this->void_reason,
            'source' => $this->source,
            'notes' => $this->notes,
            'is_sample' => $this->is_sample,
            'occurred_at' => $this->occurred_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
            'items' => TransactionItemResource::collection($this->whenLoaded('items')),
            'payments' => PaymentResource::collection($this->whenLoaded('payments')),
        ];
    }
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Order
 */
class OrderResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'store_id' => $this->store_id,
            'order_number' => $this->order_number,
            'status' => $this->status,
            'source' => $this->source,
            'buyer_name' => $this->buyer_name,
            'buyer_phone' => $this->buyer_phone,
            'notes' => $this->notes,
            'subtotal' => (float) $this->subtotal,
            'total' => (float) $this->total,
            'item_count' => (float) $this->item_count,
            'transaction_id' => $this->transaction_id,
            'transaction_number' => $this->whenLoaded(
                'transaction',
                fn () => $this->transaction?->transaction_number,
            ),
            'placed_at' => $this->placed_at?->toIso8601String(),
            'processed_at' => $this->processed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'items' => OrderItemResource::collection($this->whenLoaded('items')),
        ];
    }
}

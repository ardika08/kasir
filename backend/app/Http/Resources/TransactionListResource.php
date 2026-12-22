<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Transaction
 */
class TransactionListResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'transaction_number' => $this->transaction_number,
            'customer_name' => $this->customer_name,
            'cashier_name' => $this->cashier_name,
            'occurred_at' => $this->occurred_at?->toIso8601String(),
            'status' => $this->status,
            'source' => $this->source,
            'total' => (float) $this->total,
            'paid_total' => (float) $this->paid_total,
            'change_total' => (float) $this->change_total,
            'item_count' => (float) ($this->items_sum_qty ?? $this->items->sum('qty')),
            'product_count' => $this->items->count(),
            'quantities' => $this->items
                ->groupBy(fn ($item) => trim((string) ($item->unit_name ?? '')))
                ->map(fn ($group, $unit) => [
                    'unit' => $unit === '' ? null : $unit,
                    'qty' => (float) $group->sum('qty'),
                ])
                ->values()
                ->all(),
            'payment_methods' => $this->payments
                ->pluck('method')
                ->unique()
                ->values()
                ->all(),
            'is_sample' => $this->is_sample,
        ];
    }
}

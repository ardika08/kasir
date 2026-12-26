<?php

namespace App\Services\Receipt;

use App\Models\Store;
use App\Models\Transaction;
use App\Support\ModifierSnapshot;
use Illuminate\Database\Eloquent\ModelNotFoundException;

class ReceiptService
{
    /**
     * @return array<string, mixed>
     */
    public function build(Transaction $transaction): array
    {
        $transaction->loadMissing(['items', 'payments', 'voidedBy']);

        $store = Store::query()->find($transaction->store_id);

        if ($store === null) {
            throw (new ModelNotFoundException)->setModel(Store::class, [$transaction->store_id]);
        }

        $occurredAt = $transaction->occurred_at?->copy()->timezone(
            $store->timezone ?: config('app.timezone'),
        );

        $items = $transaction->items->map(fn ($item) => [
            'product_name' => $item->product_name,
            'sku' => $item->sku,
            'unit_name' => $item->unit_name,
            'qty' => (float) $item->qty,
            'unit_price' => (float) $item->unit_price,
            'gross_amount' => (float) $item->gross_amount,
            'discount_type' => $item->discount_type,
            'discount_value' => $item->discount_value !== null ? (float) $item->discount_value : null,
            'discount_amount' => (float) $item->discount_amount,
            'subtotal' => (float) $item->subtotal,
            // Pilihan produk: unit_price = base_unit_price + modifiers_total.
            'base_unit_price' => $item->base_unit_price !== null ? (float) $item->base_unit_price : null,
            'modifiers' => ModifierSnapshot::forResponse($item->modifiers),
            'modifiers_total' => (float) ($item->modifiers_total ?? 0),
            'modifiers_label' => ModifierSnapshot::label($item->modifiers),
        ])->values()->all();

        $payments = $transaction->payments->map(fn ($payment) => [
            'method' => $payment->method,
            'label' => $this->methodLabel($payment->method),
            'amount' => (float) $payment->amount,
            'tendered_amount' => $payment->tendered_amount !== null
                ? (float) $payment->tendered_amount
                : null,
            'change_amount' => (float) $payment->change_amount,
            'reference_number' => $payment->reference_number,
        ])->values()->all();

        $watermark = $store->plan === 'free'
            ? ['brand' => 'KasirPro', 'tagline' => 'Lebih dari Sekadar Kasir.']
            : null;

        $isPremium = $store->plan === 'premium';

        return [
            'store' => [
                'id' => $store->id,
                'name' => $store->name,
                'address' => $store->address,
                'phone' => $store->phone,
                'logo_url' => $store->logo_url,
                'initials' => $this->initials($store->name),
                'plan' => $store->plan,
                'receipt_width' => $store->receipt_width,
                'timezone' => $store->timezone,
            ],
            'transaction' => [
                'id' => $transaction->id,
                'transaction_number' => $transaction->transaction_number,
                'occurred_at' => $occurredAt?->toIso8601String(),
                'status' => $transaction->status,
                'voided_at' => $transaction->voided_at?->toIso8601String(),
                'voided_by_name' => $transaction->voidedBy?->name,
                'void_reason' => $transaction->void_reason,
                'customer_name' => $transaction->customer_name,
                'cashier_name' => $transaction->cashier_name,
                'subtotal' => (float) $transaction->subtotal,
                'item_discount_total' => (float) $transaction->item_discount_total,
                'order_discount_amount' => round((float) $transaction->discount_total - (float) $transaction->item_discount_total, 2),
                'order_discount_type' => $transaction->order_discount_type,
                'order_discount_value' => $transaction->order_discount_value !== null ? (float) $transaction->order_discount_value : null,
                'discount_total' => (float) $transaction->discount_total,
                'total' => (float) $transaction->total,
                'paid_total' => (float) $transaction->paid_total,
                'change_total' => (float) $transaction->change_total,
            ],
            'items' => $items,
            'payments' => $payments,
            'watermark' => $watermark,
            'text' => $this->text($store, $transaction, $items, $payments, $occurredAt, $isPremium),
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @param  array<int, array<string, mixed>>  $payments
     */
    private function text(
        Store $store,
        Transaction $transaction,
        array $items,
        array $payments,
        ?\Carbon\CarbonInterface $occurredAt,
        bool $isPremium,
    ): string {
        $lines = [
            $store->name,
            $store->address ?? '',
            $store->phone ?? '',
            '',
            'STRUK PEMBAYARAN',
            'No: '.$transaction->transaction_number,
            'Tanggal: '.($occurredAt?->format('d/m/Y H:i') ?? '-'),
            'Kasir: '.($transaction->cashier_name ?? '-'),
            'Pelanggan: '.($transaction->customer_name ?? 'Umum'),
            '',
        ];

        foreach ($items as $item) {
            $lines[] = $item['product_name'];

            if ($item['modifiers_label'] !== '') {
                $lines[] = '  + '.$item['modifiers_label'];
            }
            $lines[] = $item['qty'].' x '.$this->money($item['unit_price']).' = '.$this->money($item['subtotal']);

            if ($item['discount_amount'] > 0) {
                $lines[] = 'Diskon: -'.$this->money($item['discount_amount']);
            }
        }

        $lines[] = '';
        $lines[] = 'Subtotal: '.$this->money((float) $transaction->subtotal);

        if ((float) $transaction->item_discount_total > 0) {
            $lines[] = 'Diskon item: -'.$this->money((float) $transaction->item_discount_total);
        }

        $orderDiscountAmount = round(
            (float) $transaction->discount_total - (float) $transaction->item_discount_total,
            2,
        );

        if ($orderDiscountAmount > 0) {
            $label = 'Diskon pesanan';
            if ($transaction->order_discount_type === 'percent' && $transaction->order_discount_value !== null) {
                $label .= ' ('.rtrim(rtrim(number_format((float) $transaction->order_discount_value, 2, ',', '.'), '0'), ',').'%)';
            }
            $lines[] = $label.': -'.$this->money($orderDiscountAmount);
        }

        $lines[] = 'TOTAL: '.$this->money((float) $transaction->total);

        if ($transaction->status === 'voided') {
            $lines[] = 'Status: DIBATALKAN';
            if ($transaction->voidedBy?->name) {
                $lines[] = 'Dibatalkan oleh: '.$transaction->voidedBy->name;
            }
            if ($transaction->voided_at !== null) {
                $lines[] = 'Waktu pembatalan: '.$transaction->voided_at->copy()->timezone(
                    $store->timezone ?: config('app.timezone'),
                )->format('d/m/Y H:i');
            }
            if ($transaction->void_reason) {
                $lines[] = 'Alasan: '.$transaction->void_reason;
            }
        }

        foreach ($payments as $payment) {
            $lines[] = 'Bayar ('.$payment['label'].'): '.$this->money($payment['amount']);

            if ($payment['tendered_amount'] !== null) {
                $lines[] = 'Uang diterima: '.$this->money($payment['tendered_amount']);
            }

            if ($payment['change_amount'] > 0) {
                $lines[] = 'Kembalian: '.$this->money($payment['change_amount']);
            }
        }

        if ($payments === [] && $transaction->status !== 'voided') {
            $lines[] = 'Status: BELUM DIBAYAR';
        }

        $lines[] = '';
        $lines[] = 'Terima kasih telah berbelanja.';

        if (! $isPremium) {
            $lines[] = '';
            $lines[] = 'KasirPro — Lebih dari Sekadar Kasir.';
        }

        return implode("\n", $lines);
    }

    private function methodLabel(string $method): string
    {
        return match ($method) {
            'cash' => 'Tunai',
            'qris' => 'QRIS',
            'transfer' => 'Transfer',
            'card' => 'Kartu',
            default => ucfirst($method),
        };
    }

    private function money(float $value): string
    {
        return 'Rp'.number_format($value, 0, ',', '.');
    }

    private function initials(string $name): string
    {
        $words = preg_split('/\s+/', trim($name)) ?: [];
        $initials = '';

        foreach (array_slice($words, 0, 2) as $word) {
            $initials .= mb_strtoupper(mb_substr($word, 0, 1));
        }

        return $initials !== '' ? $initials : '?';
    }
}

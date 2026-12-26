<?php

namespace App\Services\Catalog;

use App\Models\Order;
use App\Models\Product;
use App\Models\Transaction;
use App\Services\Checkout\PaymentBuilder;
use App\Services\Checkout\TransactionNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderConversionService
{
    public function __construct(
        private readonly PaymentBuilder $payments,
        private readonly TransactionNumberGenerator $numbers,
        private readonly StockService $stock,
    ) {
    }

    /**
     * @param  array{
     *     payment_method?: string,
     *     tendered_amount?: float|int|null,
     *     reference_number?: string|null,
     *     cashier_name?: string|null,
     *     user_id?: string|null,
     *     transaction_number?: string|null
     * }  $options
     */
    public function convert(Order $order, array $options = []): Transaction
    {
        return DB::transaction(function () use ($order, $options) {
            $locked = Order::query()
                ->whereKey($order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->transaction_id !== null) {
                return Transaction::query()
                    ->with(['items', 'payments'])
                    ->findOrFail($locked->transaction_id);
            }

            if ($locked->status === 'cancelled') {
                throw ValidationException::withMessages([
                    'status' => 'Pesanan yang dibatalkan tidak dapat diproses.',
                ]);
            }

            if ($locked->status === 'completed') {
                throw ValidationException::withMessages([
                    'status' => 'Pesanan sudah selesai.',
                ]);
            }

            $items = $locked->items()->orderBy('created_at')->orderBy('id')->get();

            if ($items->isEmpty()) {
                throw ValidationException::withMessages([
                    'items' => 'Pesanan tidak memiliki item untuk diproses.',
                ]);
            }

            $products = Product::withTrashed()
                ->where('store_id', $locked->store_id)
                ->whereIn('id', $items->pluck('product_id')->filter()->all())
                ->get()
                ->keyBy('id');

            $total = 0.0;
            // Stok dicek atas total qty per produk: satu produk bisa muncul di
            // beberapa baris (pilihan berbeda), sama seperti saat pesanan dibuat.
            $qtyByProduct = [];

            foreach ($items as $item) {
                $product = $item->product_id ? $products->get($item->product_id) : null;

                if ($product === null) {
                    throw ValidationException::withMessages([
                        'items' => "Produk {$item->name} tidak ditemukan pada toko ini.",
                    ]);
                }

                $qtyByProduct[$product->id] = round(($qtyByProduct[$product->id] ?? 0) + (float) $item->quantity, 3);

                if ((float) $product->stock + 0.0005 < $qtyByProduct[$product->id]) {
                    throw ValidationException::withMessages([
                        'items' => "Stok {$item->name} tidak mencukupi.",
                    ]);
                }

                $total += (float) $item->subtotal;
            }

            $total = (float) round($total);

            if (abs($total - (float) $locked->total) > 0.01) {
                throw ValidationException::withMessages([
                    'total' => 'Total pesanan tidak konsisten dengan item pesanan.',
                ]);
            }

            $method = $options['payment_method'] ?? 'cash';

            if (! in_array($method, ['cash', 'qris', 'transfer', 'card'], true)) {
                throw ValidationException::withMessages([
                    'payment_method' => 'Metode pembayaran tidak dikenal.',
                ]);
            }

            $paymentRows = $this->payments->build([
                [
                    'method' => $method,
                    'amount' => $total,
                    'tendered_amount' => $options['tendered_amount'] ?? null,
                    'reference_number' => $options['reference_number'] ?? null,
                ],
            ], $total);

            $occurredAt = Carbon::now();

            $transaction = Transaction::create([
                'store_id' => $locked->store_id,
                'user_id' => $options['user_id'] ?? null,
                'customer_name' => $locked->buyer_name,
                'cashier_name' => $options['cashier_name'] ?? null,
                'transaction_number' => $this->numbers->generate(
                    $locked->store_id,
                    $options['transaction_number'] ?? null,
                    $occurredAt,
                ),
                'subtotal' => $total,
                'item_discount_total' => 0,
                'order_discount_type' => null,
                'order_discount_value' => null,
                'discount_total' => 0,
                'total' => $total,
                'paid_total' => $this->payments->total($paymentRows),
                'change_total' => $this->payments->changeTotal($paymentRows),
                'status' => 'completed',
                'source' => 'wa_order',
                'notes' => $locked->notes ?? "Pesanan {$locked->order_number}",
                'is_sample' => false,
                'occurred_at' => $occurredAt,
            ]);

            foreach ($items as $item) {
                $transaction->items()->create([
                    'product_id' => $item->product_id,
                    'product_name' => $item->name,
                    'sku' => $item->sku,
                    'unit_name' => $item->unit,
                    'qty' => $item->quantity,
                    'unit_price' => $item->price,
                    'gross_amount' => (float) round((float) $item->price * (float) $item->quantity),
                    'discount_type' => null,
                    'discount_value' => null,
                    'discount_amount' => 0,
                    'subtotal' => $item->subtotal,
                    // Pilihan produk ikut dari pesanan; price pesanan sudah harga efektif.
                    'base_unit_price' => $item->base_unit_price,
                    'modifiers' => $item->modifiers,
                    'modifiers_total' => $item->modifiers_total ?? 0,
                ]);

                $this->stock->applyMovement(
                    $locked->store_id,
                    $item->product_id,
                    -(float) $item->quantity,
                    StockService::TYPE_SALE,
                    'order',
                    $locked->id,
                    null,
                    $occurredAt,
                    $options['user_id'] ?? null,
                );
            }

            foreach ($paymentRows as $payment) {
                $transaction->payments()->create($payment);
            }

            $locked->forceFill([
                'status' => 'completed',
                'transaction_id' => $transaction->id,
                'processed_at' => $occurredAt,
            ])->save();

            return $transaction->load(['items', 'payments']);
        });
    }
}

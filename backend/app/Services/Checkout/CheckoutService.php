<?php

namespace App\Services\Checkout;

use App\Models\Transaction;
use App\Services\Catalog\StockService;
use App\Services\Pricing\OrderTotalCalculator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class CheckoutService
{
    public function __construct(
        private readonly CheckoutLineBuilder $lineBuilder,
        private readonly OrderTotalCalculator $calculator,
        private readonly PaymentBuilder $paymentBuilder,
        private readonly TransactionNumberGenerator $numberGenerator,
        private readonly StockService $stock,
    ) {
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  string  $modifierMode  ModifierResolver::MODE_STRICT (online) atau MODE_OFFLINE (sinkron).
     *                                Sengaja parameter terpisah, bukan key di $data, agar payload
     *                                klien tidak pernah bisa memilih mode longgar.
     */
    public function checkout(array $data, string $modifierMode = ModifierResolver::MODE_STRICT): Transaction
    {
        $storeId = (string) $data['store_id'];

        if (! empty($data['id'])) {
            $existing = Transaction::query()
                ->with(['items', 'payments'])
                ->where('store_id', $storeId)
                ->whereKey($data['id'])
                ->first();

            if ($existing !== null) {
                return $existing;
            }
        }

        $lines = $this->lineBuilder->build($storeId, $data['items'], $modifierMode);
        $totals = $this->calculator->calculate($lines['calculator_items'], $data['order_discount'] ?? null);
        $paymentRows = $this->paymentBuilder->build($data['payments'], $totals['total']);

        return DB::transaction(function () use ($data, $storeId, $lines, $totals, $paymentRows) {
            $occurredAt = isset($data['occurred_at'])
                ? Carbon::parse($data['occurred_at'])->utc()
                : now();

            $payload = [
                'store_id' => $storeId,
                'user_id' => $data['user_id'] ?? null,
                'customer_name' => $data['customer_name'] ?? null,
                'cashier_name' => $data['cashier_name'] ?? null,
                'transaction_number' => $this->numberGenerator->generate(
                    $storeId,
                    $data['transaction_number'] ?? null,
                    $occurredAt,
                ),
                'subtotal' => $totals['subtotal'],
                'item_discount_total' => $totals['item_discount_total'],
                'order_discount_type' => $totals['order_discount_type'],
                'order_discount_value' => $totals['order_discount_value'],
                'discount_total' => $totals['discount_total'],
                'total' => $totals['total'],
                'paid_total' => $this->paymentBuilder->total($paymentRows),
                'change_total' => $this->paymentBuilder->changeTotal($paymentRows),
                'status' => 'completed',
                'source' => $data['source'] ?? 'pos',
                'notes' => $data['notes'] ?? null,
                'is_sample' => $data['is_sample'] ?? false,
                'occurred_at' => $occurredAt,
            ];

            if (! empty($data['id'])) {
                $payload['id'] = $data['id'];
            }

            $transaction = Transaction::create($payload);

            foreach ($totals['items'] as $index => $item) {
                $product = $lines['products'][$data['items'][$index]['product_id']];

                $transaction->items()->create([
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'sku' => $product->sku,
                    'unit_name' => $data['items'][$index]['unit_name'] ?? null,
                    'qty' => $item['qty'],
                    'unit_price' => $item['unit_price'],
                    'gross_amount' => $item['gross_amount'],
                    'discount_type' => $item['discount_type'],
                    'discount_value' => $item['discount_value'],
                    'discount_amount' => $item['discount_amount'],
                    'subtotal' => $item['subtotal'],
                    ...self::extraColumns($lines['item_extras'][$index] ?? null),
                ]);

                $this->stock->applyMovement(
                    $storeId,
                    $product->id,
                    -$item['qty'],
                    StockService::TYPE_SALE,
                    'transaction',
                    $transaction->id,
                    null,
                    $occurredAt,
                );
            }

            foreach ($paymentRows as $payment) {
                $transaction->payments()->create($payment);
            }

            return $transaction->load(['items', 'payments']);
        });
    }

    /**
     * Kolom snapshot pilihan produk untuk baris item (transaksi / open bill).
     *
     * @param  array{base_unit_price?: float, modifiers?: list<array<string, mixed>>|null, modifiers_total?: float}|null  $extras
     * @return array{base_unit_price: float|null, modifiers: list<array<string, mixed>>|null, modifiers_total: float}
     */
    public static function extraColumns(?array $extras): array
    {
        return [
            'base_unit_price' => $extras['base_unit_price'] ?? null,
            'modifiers' => $extras['modifiers'] ?? null,
            'modifiers_total' => $extras['modifiers_total'] ?? 0,
        ];
    }
}

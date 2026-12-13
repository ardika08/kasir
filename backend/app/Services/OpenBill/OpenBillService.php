<?php

namespace App\Services\OpenBill;

use App\Models\OpenBill;
use App\Models\Transaction;
use App\Services\Catalog\StockService;
use App\Services\Checkout\CheckoutLineBuilder;
use App\Services\Checkout\PaymentBuilder;
use App\Services\Checkout\TransactionNumberGenerator;
use App\Services\Pricing\OrderTotalCalculator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OpenBillService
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
     */
    public function create(array $data): OpenBill
    {
        $storeId = (string) $data['store_id'];

        if (! empty($data['id'])) {
            $existing = OpenBill::query()
                ->with('items')
                ->where('store_id', $storeId)
                ->whereKey($data['id'])
                ->first();

            if ($existing !== null) {
                return $existing;
            }
        }

        $lines = $this->lineBuilder->build($storeId, $data['items']);
        $totals = $this->calculator->calculate($lines['calculator_items'], $data['order_discount'] ?? null);

        return DB::transaction(function () use ($data, $storeId, $lines, $totals) {
            $payload = [
                'store_id' => $storeId,
                'user_id' => $data['user_id'] ?? null,
                'customer_name' => $data['customer_name'] ?? null,
                'subtotal' => $totals['subtotal'],
                'item_discount_total' => $totals['item_discount_total'],
                'order_discount_type' => $totals['order_discount_type'],
                'order_discount_value' => $totals['order_discount_value'],
                'discount_total' => $totals['discount_total'],
                'total' => $totals['total'],
                'status' => 'open',
                'completed_transaction_id' => null,
                'is_sample' => $data['is_sample'] ?? false,
            ];

            if (! empty($data['id'])) {
                $payload['id'] = $data['id'];
            }

            $bill = OpenBill::create($payload);

            foreach ($totals['items'] as $index => $item) {
                $product = $lines['products'][$data['items'][$index]['product_id']];

                $bill->items()->create([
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
                ]);
            }

            return $bill->load('items');
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function complete(OpenBill $bill, array $data): Transaction
    {
        if ($bill->status === 'completed') {
            return $this->completedTransaction($bill);
        }

        if ($bill->status !== 'open') {
            throw ValidationException::withMessages([
                'status' => 'Open Bill ini tidak bisa diselesaikan.',
            ]);
        }

        return DB::transaction(function () use ($bill, $data) {
            $locked = OpenBill::query()
                ->with('items')
                ->whereKey($bill->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === 'completed') {
                return $this->completedTransaction($locked);
            }

            if ($locked->status !== 'open') {
                throw ValidationException::withMessages([
                    'status' => 'Open Bill ini tidak bisa diselesaikan.',
                ]);
            }

            $paymentRows = $this->paymentBuilder->build($data['payments'], (float) $locked->total);
            $occurredAt = isset($data['occurred_at'])
                ? Carbon::parse($data['occurred_at'])
                : now();

            $transaction = Transaction::create([
                'store_id' => $locked->store_id,
                'user_id' => $data['user_id'] ?? $locked->user_id,
                'customer_name' => $locked->customer_name,
                'cashier_name' => $data['cashier_name'] ?? null,
                'transaction_number' => $this->numberGenerator->generate(
                    $locked->store_id,
                    $data['transaction_number'] ?? null,
                    $occurredAt,
                ),
                'subtotal' => $locked->subtotal,
                'item_discount_total' => $locked->item_discount_total,
                'order_discount_type' => $locked->order_discount_type,
                'order_discount_value' => $locked->order_discount_value,
                'discount_total' => $locked->discount_total,
                'total' => $locked->total,
                'paid_total' => $this->paymentBuilder->total($paymentRows),
                'change_total' => $this->paymentBuilder->changeTotal($paymentRows),
                'status' => 'completed',
                'source' => 'open_bill',
                'notes' => $data['notes'] ?? null,
                'is_sample' => $locked->is_sample,
                'occurred_at' => $occurredAt,
            ]);

            foreach ($locked->items as $item) {
                $transaction->items()->create([
                    'product_id' => $item->product_id,
                    'product_name' => $item->product_name,
                    'sku' => $item->sku,
                    'unit_name' => $item->unit_name,
                    'qty' => $item->qty,
                    'unit_price' => $item->unit_price,
                    'gross_amount' => $item->gross_amount,
                    'discount_type' => $item->discount_type,
                    'discount_value' => $item->discount_value,
                    'discount_amount' => $item->discount_amount,
                    'subtotal' => $item->subtotal,
                ]);

                if ($item->product_id !== null) {
                    $this->stock->applyMovement(
                        $locked->store_id,
                        $item->product_id,
                        -$item->qty,
                        StockService::TYPE_SALE,
                        'open_bill',
                        $transaction->id,
                        null,
                        $occurredAt,
                    );
                }
            }

            foreach ($paymentRows as $payment) {
                $transaction->payments()->create($payment);
            }

            $locked->forceFill([
                'status' => 'completed',
                'completed_transaction_id' => $transaction->id,
            ])->save();

            return $transaction->load(['items', 'payments']);
        });
    }

    private function completedTransaction(OpenBill $bill): Transaction
    {
        $transaction = $bill->completedTransaction()
            ->with(['items', 'payments'])
            ->first();

        if ($transaction === null) {
            throw ValidationException::withMessages([
                'status' => 'Transaksi penyelesaian Open Bill tidak ditemukan.',
            ]);
        }

        return $transaction;
    }
}

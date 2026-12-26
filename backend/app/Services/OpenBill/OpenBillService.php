<?php

namespace App\Services\OpenBill;

use App\Models\OpenBill;
use App\Models\OpenBillItem;
use App\Models\Transaction;
use App\Services\Catalog\StockService;
use App\Services\Checkout\CheckoutLineBuilder;
use App\Services\Checkout\CheckoutService;
use App\Services\Checkout\ModifierResolver;
use App\Services\Checkout\PaymentBuilder;
use App\Services\Checkout\TransactionNumberGenerator;
use App\Services\Pricing\OrderTotalCalculator;
use App\Support\ModifierSnapshot;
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
     * @param  string  $modifierMode  ModifierResolver::MODE_STRICT (REST) atau MODE_OFFLINE (sinkron)
     */
    public function create(array $data, string $modifierMode = ModifierResolver::MODE_STRICT): OpenBill
    {
        $storeId = (string) $data['store_id'];

        if (! empty($data['id'])) {
            $existing = OpenBill::withTrashed()
                ->with('items')
                ->where('store_id', $storeId)
                ->whereKey($data['id'])
                ->first();

            if ($existing !== null) {
                if ($existing->trashed()) {
                    if ($existing->status !== 'open') {
                        throw ValidationException::withMessages([
                            'status' => 'Open Bill yang sudah selesai tidak bisa dipulihkan.',
                        ]);
                    }

                    return $this->update($existing, $data, $modifierMode);
                }

                return $existing;
            }
        }

        $lines = $this->lineBuilder->build($storeId, $data['items'], $modifierMode);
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
                    ...CheckoutService::extraColumns($lines['item_extras'][$index] ?? null),
                ]);
            }

            return $bill->load('items');
        });
    }

    /**
     * Perbarui isi Open Bill yang masih terbuka. Tidak menyentuh stok atau transaksi.
     *
     * Baris yang identik dengan baris lama (produk + opsi sama, qty boleh beda)
     * memakai ulang snapshot pilihannya tanpa validasi ulang; hanya baris baru
     * atau yang pilihannya berubah yang divalidasi sesuai $modifierMode.
     *
     * @param  array<string, mixed>  $data
     * @param  string  $modifierMode  ModifierResolver::MODE_STRICT (REST) atau MODE_OFFLINE (sinkron)
     */
    public function update(OpenBill $bill, array $data, string $modifierMode = ModifierResolver::MODE_STRICT): OpenBill
    {
        $storeId = (string) $data['store_id'];

        if ($bill->status !== 'open') {
            throw ValidationException::withMessages([
                'status' => 'Open Bill yang sudah selesai tidak bisa diubah.',
            ]);
        }

        return DB::transaction(function () use ($bill, $data, $storeId, $modifierMode) {
            $locked = OpenBill::withTrashed()
                ->with('items')
                ->whereKey($bill->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== 'open') {
                throw ValidationException::withMessages([
                    'status' => 'Open Bill yang sudah selesai tidak bisa diubah.',
                ]);
            }

            // Dibangun setelah bill dikunci agar snapshot lama yang dipakai ulang
            // adalah isi bill terbaru. Validasi gagal = rollback (termasuk restore).
            $lines = $this->lineBuilder->build(
                $storeId,
                $data['items'],
                $modifierMode,
                self::preservedSnapshots($locked->items, $data['items'], $modifierMode),
            );
            $totals = $this->calculator->calculate($lines['calculator_items'], $data['order_discount'] ?? null);

            if ($locked->trashed()) {
                $locked->restore();
            }

            $locked->fill([
                'user_id' => $data['user_id'] ?? $locked->user_id,
                'customer_name' => $data['customer_name'] ?? null,
                'subtotal' => $totals['subtotal'],
                'item_discount_total' => $totals['item_discount_total'],
                'order_discount_type' => $totals['order_discount_type'],
                'order_discount_value' => $totals['order_discount_value'],
                'discount_total' => $totals['discount_total'],
                'total' => $totals['total'],
                'is_sample' => $data['is_sample'] ?? $locked->is_sample,
            ]);
            $locked->save();

            $locked->items()->delete();

            foreach ($totals['items'] as $index => $item) {
                $product = $lines['products'][$data['items'][$index]['product_id']];

                $locked->items()->create([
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
                    ...CheckoutService::extraColumns($lines['item_extras'][$index] ?? null),
                ]);
            }

            $locked->touch();

            return $locked->fresh('items');
        });
    }

    /**
     * Cocokkan item masuk dengan item bill lama untuk memakai ulang snapshot.
     *
     * - STRICT: baris dengan product_id + id opsi (terurut) yang sama dengan baris
     *   lama yang belum terpakai dianggap tidak berubah.
     * - OFFLINE: payload offline adalah sumber kebenaran, kecuali klien lama yang
     *   sama sekali tidak mengirim key "modifiers": snapshot baris lama pertama
     *   dengan product_id sama (dan berpilihan) dipertahankan. "modifiers": []
     *   tetap berarti tanpa pilihan.
     *
     * @param  iterable<int, OpenBillItem>  $existingItems
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array{base_unit_price: float|null, modifiers: list<array<string, mixed>>|null, modifiers_total: float}>
     */
    public static function preservedSnapshots(iterable $existingItems, array $items, string $modifierMode): array
    {
        $pool = [];
        foreach ($existingItems as $existing) {
            if ($existing->product_id === null) {
                continue;
            }

            $pool[] = [
                'item' => $existing,
                'product_id' => (string) $existing->product_id,
                'option_ids' => ModifierSnapshot::optionIds($existing->modifiers),
            ];
        }

        $preserved = [];

        foreach ($items as $index => $item) {
            $productId = (string) ($item['product_id'] ?? '');
            $hasModifiersKey = is_array($item) && array_key_exists('modifiers', $item);

            if ($modifierMode === ModifierResolver::MODE_OFFLINE) {
                if ($hasModifiersKey) {
                    continue;
                }

                $match = self::takeFromPool(
                    $pool,
                    fn (array $row) => $row['product_id'] === $productId && $row['option_ids'] !== [],
                );
            } else {
                $optionIds = ModifierSnapshot::optionIds($item['modifiers'] ?? null);
                $match = self::takeFromPool(
                    $pool,
                    fn (array $row) => $row['product_id'] === $productId && $row['option_ids'] === $optionIds,
                );
            }

            if ($match === null) {
                continue;
            }

            $modifiers = is_array($match->modifiers) && $match->modifiers !== [] ? array_values($match->modifiers) : null;
            $modifiersTotal = round((float) ($match->modifiers_total ?? 0), 2);
            $base = $match->base_unit_price !== null
                ? (float) $match->base_unit_price
                : round((float) $match->unit_price - $modifiersTotal, 2);

            $preserved[$index] = [
                'base_unit_price' => round($base, 2),
                'modifiers' => $modifiers,
                'modifiers_total' => $modifiers === null ? 0.0 : $modifiersTotal,
            ];
        }

        return $preserved;
    }

    /**
     * @param  list<array{item: OpenBillItem, product_id: string, option_ids: list<string>}>  $pool
     */
    private static function takeFromPool(array &$pool, callable $predicate): ?OpenBillItem
    {
        foreach ($pool as $key => $row) {
            if ($predicate($row)) {
                unset($pool[$key]);

                return $row['item'];
            }
        }

        return null;
    }

    public function delete(OpenBill $bill): OpenBill
    {
        if ($bill->status === 'completed') {
            throw ValidationException::withMessages([
                'status' => 'Open Bill yang sudah dibayar tidak bisa dihapus.',
            ]);
        }

        if (! $bill->trashed()) {
            $bill->delete();
        }

        return $bill;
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

            $transactionPayload = [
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
            ];

            if (! empty($data['id'])) {
                $transactionPayload['id'] = $data['id'];
            }

            $transaction = Transaction::create($transactionPayload);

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
                    'base_unit_price' => $item->base_unit_price,
                    'modifiers' => $item->modifiers,
                    'modifiers_total' => $item->modifiers_total ?? 0,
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

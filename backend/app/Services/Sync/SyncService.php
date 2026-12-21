<?php

namespace App\Services\Sync;

use App\Models\OpenBill;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\Transaction;
use App\Models\Unit;
use App\Services\Catalog\StockService;
use App\Services\Checkout\CheckoutService;
use App\Services\OpenBill\OpenBillService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SyncService
{
    public function __construct(
        private readonly CheckoutService $checkout,
        private readonly OpenBillService $openBills,
        private readonly StockService $stock,
    ) {
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function push(array $data): array
    {
        $storeId = (string) $data['store_id'];
        $unitPayloads = $data['units'] ?? [];
        $supplierPayloads = $data['suppliers'] ?? [];
        $productPayloads = $data['products'] ?? [];
        $stockPayloads = $data['stock_movements'] ?? [];
        $transactionPayloads = $data['transactions'] ?? [];
        $openBillPayloads = $data['open_bills'] ?? [];
        $deletedProducts = $data['deleted_products'] ?? [];
        $deletedSuppliers = $data['deleted_suppliers'] ?? [];
        $deletedOpenBills = $data['deleted_open_bills'] ?? [];

        if (
            $unitPayloads === []
            && $supplierPayloads === []
            && $productPayloads === []
            && $stockPayloads === []
            && $transactionPayloads === []
            && $openBillPayloads === []
            && $deletedProducts === []
            && $deletedSuppliers === []
            && $deletedOpenBills === []
        ) {
            throw ValidationException::withMessages([
                'transactions' => 'Tidak ada perubahan untuk disinkronkan.',
            ]);
        }

        $results = [
            'units' => [],
            'suppliers' => [],
            'products' => [],
            'stock_movements' => [],
            'transactions' => [],
            'open_bills' => [],
            'deleted_products' => [],
            'deleted_suppliers' => [],
            'deleted_open_bills' => [],
        ];

        DB::transaction(function () use (
            $storeId,
            $unitPayloads,
            $supplierPayloads,
            $productPayloads,
            $stockPayloads,
            $transactionPayloads,
            $openBillPayloads,
            $deletedProducts,
            $deletedSuppliers,
            $deletedOpenBills,
            &$results,
        ) {
            foreach ($unitPayloads as $index => $payload) {
                try {
                    $results['units'][] = $this->pushUnit($payload);
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "units.{$index}");
                }
            }

            foreach ($supplierPayloads as $index => $payload) {
                try {
                    $results['suppliers'][] = $this->pushSupplier($storeId, $payload);
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "suppliers.{$index}");
                }
            }

            foreach ($productPayloads as $index => $payload) {
                try {
                    $results['products'][] = $this->pushProduct($storeId, $payload);
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "products.{$index}");
                }
            }

            foreach ($stockPayloads as $index => $payload) {
                try {
                    $results['stock_movements'][] = $this->pushStockMovement($storeId, $payload);
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "stock_movements.{$index}");
                }
            }

            foreach ($openBillPayloads as $index => $payload) {
                try {
                    $billData = [
                        'store_id' => $storeId,
                        ...$payload,
                    ];
                    $existing = OpenBill::withTrashed()
                        ->with('items')
                        ->where('store_id', $storeId)
                        ->whereKey($payload['id'])
                        ->first();

                    if ($existing === null) {
                        $bill = $this->openBills->create($billData);
                        $status = 'created';
                    } elseif ($existing->status === 'completed') {
                        $bill = $existing;
                        $status = 'existing';
                    } elseif (! $existing->trashed() && $this->openBillPayloadMatches($existing, $billData)) {
                        $bill = $existing;
                        $status = 'existing';
                    } else {
                        $bill = $this->openBills->update($existing, $billData);
                        $status = 'updated';
                    }
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "open_bills.{$index}");
                }

                $results['open_bills'][] = [
                    'id' => $bill->id,
                    'status' => $status,
                ];
            }

            foreach ($transactionPayloads as $index => $payload) {
                $existingByNumber = null;
                $requestedNumber = trim((string) ($payload['transaction_number'] ?? ''));
                if ($requestedNumber !== '') {
                    $existingByNumber = Transaction::withTrashed()
                        ->where('store_id', $storeId)
                        ->where('transaction_number', $requestedNumber)
                        ->first();
                }

                if ($existingByNumber !== null) {
                    $results['transactions'][] = [
                        'id' => $existingByNumber->id,
                        'transaction_number' => $existingByNumber->transaction_number,
                        'status' => 'existing',
                    ];

                    continue;
                }

                try {
                    if (! empty($payload['open_bill_id'])) {
                        $bill = $this->prepareOpenBillForPayment($storeId, $payload);
                        $transaction = $this->openBills->complete($bill, [
                            'id' => $payload['id'] ?? null,
                            'user_id' => $payload['user_id'] ?? null,
                            'cashier_name' => $payload['cashier_name'] ?? null,
                            'transaction_number' => $payload['transaction_number'] ?? null,
                            'occurred_at' => $payload['occurred_at'] ?? null,
                            'notes' => $payload['notes'] ?? null,
                            'payments' => $payload['payments'],
                        ]);
                    } else {
                        $transaction = $this->checkout->checkout([
                            'store_id' => $storeId,
                            ...$payload,
                        ]);
                    }
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "transactions.{$index}");
                }

                $results['transactions'][] = [
                    'id' => $transaction->id,
                    'transaction_number' => $transaction->transaction_number,
                    'status' => $transaction->wasRecentlyCreated ? 'created' : 'existing',
                ];
            }

            foreach ($deletedProducts as $id) {
                $results['deleted_products'][] = $this->deleteProduct($storeId, (string) $id);
            }

            foreach ($deletedSuppliers as $id) {
                $results['deleted_suppliers'][] = $this->deleteSupplier($storeId, (string) $id);
            }

            foreach ($deletedOpenBills as $id) {
                $results['deleted_open_bills'][] = $this->deleteOpenBill($storeId, (string) $id);
            }
        });

        $statuses = collect($results)
            ->flatMap(fn (array $items) => collect($items)->pluck('status'));

        return [
            'data' => $results,
            'meta' => [
                'server_time' => now()->toIso8601String(),
                'created' => $statuses->filter(fn ($status) => $status === 'created')->count(),
                'updated' => $statuses->filter(fn ($status) => $status === 'updated')->count(),
                'existing' => $statuses->filter(fn ($status) => $status === 'existing')->count(),
                'deleted' => $statuses->filter(fn ($status) => $status === 'deleted')->count(),
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{
     *     units: Collection<int, Unit>,
     *     suppliers: Collection<int, Supplier>,
     *     products: Collection<int, Product>,
     *     stock_movements: Collection<int, StockMovement>,
     *     open_bills: Collection<int, OpenBill>,
     *     transactions: Collection<int, Transaction>,
     *     meta: array<string, mixed>
     * }
     */
    public function pull(array $data): array
    {
        $storeId = (string) $data['store_id'];
        $since = isset($data['since']) ? Carbon::parse($data['since']) : null;
        $limit = (int) ($data['limit'] ?? 200);
        $snapshot = now();

        $units = Unit::query()
            ->where('updated_at', '<=', $snapshot)
            ->when($since !== null, fn ($query) => $query->where('updated_at', '>=', $since))
            ->orderBy('name')
            ->get();
        $suppliers = $this->pullQuery(Supplier::withTrashed(), $storeId, $since, $snapshot, $limit)->get();
        $products = $this->pullQuery(
            Product::withTrashed()->with(['unit:id,name,abbreviation', 'supplier:id,name']),
            $storeId,
            $since,
            $snapshot,
            $limit,
        )->get();
        $stockMovements = $this->pullQuery(StockMovement::query(), $storeId, $since, $snapshot, $limit)->get();
        $openBills = $this->pullQuery(OpenBill::withTrashed()->with('items'), $storeId, $since, $snapshot, $limit)->get();
        $transactions = $this->pullQuery(
            Transaction::withTrashed()->with(['items', 'payments']),
            $storeId,
            $since,
            $snapshot,
            $limit,
        )->get();

        $merged = collect()
            ->merge($suppliers->map(fn (Supplier $supplier) => $this->sortable('supplier', $supplier)))
            ->merge($products->map(fn (Product $product) => $this->sortable('product', $product)))
            ->merge($stockMovements->map(fn (StockMovement $movement) => $this->sortable('stock_movement', $movement)))
            ->merge($openBills->map(fn (OpenBill $bill) => $this->sortable('open_bill', $bill)))
            ->merge($transactions->map(fn (Transaction $transaction) => $this->sortable('transaction', $transaction)))
            ->sortBy('sort')
            ->values();

        $selected = $merged->take($limit);
        $hasMore = $merged->count() >= $limit;
        $last = $selected->last();
        $nextCursor = $last !== null ? $last['model']->updated_at : $snapshot;

        $selectedUnits = $units;
        $selectedSuppliers = $selected->where('type', 'supplier')->pluck('model')->values();
        $selectedProducts = $selected->where('type', 'product')->pluck('model')->values();
        $selectedStock = $selected->where('type', 'stock_movement')->pluck('model')->values();
        $selectedBills = $selected->where('type', 'open_bill')->pluck('model')->values();
        $selectedTransactions = $selected->where('type', 'transaction')->pluck('model')->values();

        return [
            'units' => $selectedUnits,
            'suppliers' => $selectedSuppliers,
            'products' => $selectedProducts,
            'stock_movements' => $selectedStock,
            'open_bills' => $selectedBills,
            'transactions' => $selectedTransactions,
            'meta' => [
                'since' => $since?->toIso8601String(),
                'next_cursor' => $nextCursor?->toIso8601String() ?? $snapshot->toIso8601String(),
                'server_time' => $snapshot->toIso8601String(),
                'limit' => $limit,
                'has_more' => $hasMore,
                'counts' => [
                    'units' => $selectedUnits->count(),
                    'suppliers' => $selectedSuppliers->count(),
                    'products' => $selectedProducts->count(),
                    'stock_movements' => $selectedStock->count(),
                    'open_bills' => $selectedBills->count(),
                    'transactions' => $selectedTransactions->count(),
                ],
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{id: string, status: string}
     */
    private function pushUnit(array $payload): array
    {
        $id = (string) $payload['id'];
        $name = trim((string) $payload['name']);
        $abbreviation = strtolower(trim((string) $payload['abbreviation']));
        $existing = Unit::query()->whereKey($id)->first();

        $conflict = Unit::query()
            ->where('abbreviation', $abbreviation)
            ->when($existing !== null, fn ($query) => $query->where('id', '!=', $id))
            ->exists();

        if ($conflict) {
            throw ValidationException::withMessages([
                'abbreviation' => 'Singkatan satuan sudah digunakan.',
            ]);
        }

        $nameConflict = Unit::query()
            ->where('name', $name)
            ->when($existing !== null, fn ($query) => $query->where('id', '!=', $id))
            ->exists();

        if ($nameConflict) {
            throw ValidationException::withMessages([
                'name' => 'Nama satuan sudah digunakan.',
            ]);
        }

        if ($existing !== null) {
            $existing->update(['name' => $name, 'abbreviation' => $abbreviation]);

            return ['id' => $id, 'status' => 'updated'];
        }

        Unit::create([
            'id' => $id,
            'name' => $name,
            'abbreviation' => $abbreviation,
            'is_default' => (bool) ($payload['is_default'] ?? false),
        ]);

        return ['id' => $id, 'status' => 'created'];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{id: string, status: string}
     */
    private function pushSupplier(string $storeId, array $payload): array
    {
        $id = (string) $payload['id'];
        $name = trim((string) $payload['name']);
        $existing = Supplier::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($id)
            ->first();

        $nameConflict = Supplier::withTrashed()
            ->where('store_id', $storeId)
            ->where('name', $name)
            ->where('id', '!=', $id)
            ->exists();

        if ($nameConflict) {
            throw ValidationException::withMessages([
                'name' => 'Nama supplier sudah digunakan di toko ini.',
            ]);
        }

        if ($existing !== null) {
            if ($existing->trashed()) {
                $existing->restore();
            }

            $existing->update([
                'name' => $name,
                'contact' => $payload['contact'] ?? null,
                'notes' => $payload['notes'] ?? null,
            ]);

            return ['id' => $id, 'status' => 'updated'];
        }

        Supplier::create([
            'id' => $id,
            'store_id' => $storeId,
            'name' => $name,
            'contact' => $payload['contact'] ?? null,
            'notes' => $payload['notes'] ?? null,
            'is_default' => false,
        ]);

        return ['id' => $id, 'status' => 'created'];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{id: string, status: string}
     */
    private function pushProduct(string $storeId, array $payload): array
    {
        $id = (string) $payload['id'];
        $existing = Product::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($id)
            ->first();

        $unitId = $payload['unit_id'] ?? null;
        if ($unitId !== null && ! Unit::query()->whereKey($unitId)->exists()) {
            throw ValidationException::withMessages(['unit_id' => 'Satuan tidak ditemukan.']);
        }

        $supplierId = $payload['supplier_id'] ?? null;
        if ($supplierId !== null && ! Supplier::query()
            ->where('store_id', $storeId)
            ->whereKey($supplierId)
            ->exists()) {
            throw ValidationException::withMessages([
                'supplier_id' => 'Supplier tidak ditemukan pada toko ini.',
            ]);
        }

        $sku = trim((string) ($payload['sku'] ?? ''));
        $barcode = trim((string) ($payload['barcode'] ?? ''));

        if ($sku !== '') {
            $conflict = Product::withTrashed()
                ->where('store_id', $storeId)
                ->where('sku', $sku)
                ->where('id', '!=', $id)
                ->exists();

            if ($conflict) {
                throw ValidationException::withMessages(['sku' => 'SKU sudah digunakan di toko ini.']);
            }
        }

        if ($barcode !== '') {
            $conflict = Product::withTrashed()
                ->where('store_id', $storeId)
                ->where('barcode', $barcode)
                ->where('id', '!=', $id)
                ->exists();

            if ($conflict) {
                throw ValidationException::withMessages(['barcode' => 'Barcode sudah digunakan di toko ini.']);
            }
        }

        $status = $existing === null ? 'created' : 'updated';

        if ($existing !== null && $existing->trashed()) {
            $existing->restore();
        }

        $product = $existing ?? new Product;
        $product->id = $id;
        $product->store_id = $storeId;
        $product->name = trim((string) $payload['name']);
        $product->sku = $sku !== '' ? $sku : ($existing?->sku ?: $this->generateSku($storeId));
        $product->barcode = $barcode !== '' ? $barcode : null;
        $product->unit_id = $unitId;
        $product->category_id = $payload['category_id'] ?? null;
        $product->supplier_id = $supplierId;
        $product->price = $payload['price'];
        $product->cost_price = $payload['cost_price'] ?? 0;
        $product->min_stock = $payload['min_stock'] ?? 0;
        $product->image_url = $payload['image_url'] ?? null;
        $product->is_active = $payload['is_active'] ?? true;
        $product->is_sample = $payload['is_sample'] ?? false;

        if ($existing === null) {
            $product->stock = is_numeric($payload['stock'] ?? null) ? round((float) $payload['stock'], 3) : 0;
        }

        $product->save();

        if ($existing === null) {
            $this->stock->recordInitial($product);
        }

        return ['id' => $id, 'status' => $status];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{id: string, status: string}
     */
    private function pushStockMovement(string $storeId, array $payload): array
    {
        $id = (string) $payload['id'];
        $existing = StockMovement::query()->whereKey($id)->first();

        if ($existing !== null) {
            if ($existing->store_id !== $storeId) {
                throw ValidationException::withMessages([
                    'id' => 'ID pergerakan stok sudah digunakan.',
                ]);
            }

            return ['id' => $id, 'status' => 'existing'];
        }

        $product = Product::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($payload['product_id'])
            ->first();

        if ($product === null) {
            throw ValidationException::withMessages([
                'product_id' => 'Produk tidak ditemukan pada toko ini.',
            ]);
        }

        $type = (string) $payload['type'];
        $quantity = round((float) $payload['quantity'], 3);

        if ($type === StockService::TYPE_RESTOCK && $quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => 'Jumlah penambahan stok harus lebih dari 0.',
            ]);
        }

        $this->stock->applyMovement(
            $storeId,
            $product->id,
            $quantity,
            $type,
            'sync',
            null,
            $payload['notes'] ?? null,
            isset($payload['occurred_at']) ? Carbon::parse($payload['occurred_at']) : null,
            $payload['user_id'] ?? null,
            $id,
        );

        return ['id' => $id, 'status' => 'created'];
    }

    /**
     * Samakan isi bill dengan barang yang benar-benar dibayar sebelum diselesaikan.
     * Kasir bisa mengubah pesanan lalu langsung membayar, dan uangnya sudah diterima,
     * jadi bill yang belum sampai atau sudah dihapus di server tetap dicatat.
     *
     * @param  array<string, mixed>  $payload
     */
    private function prepareOpenBillForPayment(string $storeId, array $payload): OpenBill
    {
        $bill = OpenBill::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($payload['open_bill_id'])
            ->first();

        if ($bill?->status === 'completed') {
            if ($bill->completed_transaction_id !== $payload['id']) {
                throw ValidationException::withMessages([
                    'open_bill_id' => 'Open Bill ini sudah dibayar lewat transaksi lain.',
                ]);
            }

            return $bill;
        }

        $data = [
            'id' => $payload['open_bill_id'],
            'store_id' => $storeId,
            'user_id' => $payload['user_id'] ?? null,
            'customer_name' => $payload['customer_name'] ?? $bill?->customer_name,
            'items' => $payload['items'],
            'order_discount' => $payload['order_discount'] ?? null,
        ];

        return $bill === null
            ? $this->openBills->create($data)
            : $this->openBills->update($bill, $data);
    }

    /**
     * Bandingkan payload Open Bill dengan data tersimpan agar push ulang yang
     * identik tetap idempoten (status "existing", bukan update).
     *
     * @param  array<string, mixed>  $payload
     */
    private function openBillPayloadMatches(OpenBill $bill, array $payload): bool
    {
        $normalizeName = static function (mixed $value): ?string {
            if ($value === null) {
                return null;
            }

            $name = (string) $value;

            return trim($name) === '' ? null : $name;
        };

        if ($normalizeName($payload['customer_name'] ?? null) !== $normalizeName($bill->customer_name)) {
            return false;
        }

        $orderDiscount = is_array($payload['order_discount'] ?? null) ? $payload['order_discount'] : null;
        $orderType = isset($orderDiscount['type']) && in_array($orderDiscount['type'], ['nominal', 'percent'], true)
            ? $orderDiscount['type']
            : null;
        $orderValue = $orderType !== null && isset($orderDiscount['value'])
            ? round((float) $orderDiscount['value'], 2)
            : null;
        $existingOrderValue = $bill->order_discount_value !== null
            ? round((float) $bill->order_discount_value, 2)
            : null;

        if ($orderType !== $bill->order_discount_type) {
            return false;
        }

        if ($orderValue === null || $existingOrderValue === null) {
            if ($orderValue !== $existingOrderValue) {
                return false;
            }
        } elseif (abs($orderValue - $existingOrderValue) > 0.005) {
            return false;
        }

        $normalizeDiscount = static function (mixed $discount): array {
            if (! is_array($discount)) {
                return [null, null];
            }

            $type = isset($discount['type']) && in_array($discount['type'], ['nominal', 'percent'], true)
                ? $discount['type']
                : null;

            if ($type === null) {
                return [null, null];
            }

            $value = isset($discount['value']) ? round((float) $discount['value'], 2) : null;

            return [$type, $value];
        };

        $incomingItems = collect($payload['items'] ?? [])
            ->map(static function (array $item) use ($normalizeDiscount): array {
                [$type, $value] = $normalizeDiscount($item['discount'] ?? null);

                return [
                    'product_id' => (string) $item['product_id'],
                    'qty' => round((float) $item['qty'], 3),
                    'discount_type' => $type,
                    'discount_value' => $value,
                ];
            })
            ->sortBy(static fn (array $row): string => (string) json_encode($row))
            ->values()
            ->all();

        $existingItems = $bill->items
            ->map(static fn ($item): array => [
                'product_id' => (string) $item->product_id,
                'qty' => round((float) $item->qty, 3),
                'discount_type' => $item->discount_type ?: null,
                'discount_value' => $item->discount_value !== null
                    ? round((float) $item->discount_value, 2)
                    : null,
            ])
            ->sortBy(static fn (array $row): string => (string) json_encode($row))
            ->values()
            ->all();

        return $incomingItems === $existingItems;
    }

    /**
     * @return array{id: string, status: string}
     */
    private function deleteOpenBill(string $storeId, string $billId): array
    {
        $bill = OpenBill::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($billId)
            ->first();

        if ($bill === null) {
            return ['id' => $billId, 'status' => 'missing'];
        }

        if ($bill->trashed() || $bill->status === 'completed') {
            return ['id' => $billId, 'status' => 'existing'];
        }

        $bill->delete();

        return ['id' => $billId, 'status' => 'deleted'];
    }

    /**
     * @return array{id: string, status: string}
     */
    private function deleteProduct(string $storeId, string $productId): array
    {
        $product = Product::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($productId)
            ->first();

        if ($product === null) {
            return ['id' => $productId, 'status' => 'missing'];
        }

        if ($product->trashed()) {
            return ['id' => $productId, 'status' => 'existing'];
        }

        $product->delete();

        return ['id' => $productId, 'status' => 'deleted'];
    }

    /**
     * @return array{id: string, status: string}
     */
    private function deleteSupplier(string $storeId, string $supplierId): array
    {
        $supplier = Supplier::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($supplierId)
            ->first();

        if ($supplier === null) {
            return ['id' => $supplierId, 'status' => 'missing'];
        }

        if ($supplier->trashed()) {
            return ['id' => $supplierId, 'status' => 'existing'];
        }

        Product::withTrashed()
            ->where('store_id', $storeId)
            ->where('supplier_id', $supplier->id)
            ->update(['supplier_id' => null]);

        $supplier->delete();

        return ['id' => $supplierId, 'status' => 'deleted'];
    }

    /**
     * @return array{type: string, model: Unit|Supplier|Product|StockMovement|OpenBill|Transaction, sort: string}
     */
    private function sortable(
        string $type,
        Supplier|Product|StockMovement|OpenBill|Transaction $model,
    ): array {
        return [
            'type' => $type,
            'model' => $model,
            'sort' => ($model->updated_at?->format('Y-m-d H:i:s.u') ?? '').'|'.$model->id,
        ];
    }

    private function pullQuery(
        \Illuminate\Database\Eloquent\Builder $query,
        ?string $storeId,
        ?Carbon $since,
        Carbon $snapshot,
        int $limit,
    ): \Illuminate\Database\Eloquent\Builder {
        return $query
            ->when($storeId !== null, fn ($query) => $query->where('store_id', $storeId))
            ->where('updated_at', '<=', $snapshot)
            ->when($since !== null, fn ($query) => $query->where('updated_at', '>=', $since))
            ->orderBy('updated_at')
            ->orderBy('id')
            ->limit($limit);
    }

    private function generateSku(string $storeId): string
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $sku = 'SKU-'.strtoupper(Str::random(6));

            $exists = Product::withTrashed()
                ->where('store_id', $storeId)
                ->where('sku', $sku)
                ->exists();

            if (! $exists) {
                return $sku;
            }
        }

        return 'SKU-'.strtoupper(Str::random(10));
    }

    private function prefixErrors(ValidationException $exception, string $prefix): ValidationException
    {
        $errors = [];

        foreach ($exception->errors() as $field => $messages) {
            $errors["{$prefix}.{$field}"] = $messages;
        }

        return ValidationException::withMessages($errors);
    }
}

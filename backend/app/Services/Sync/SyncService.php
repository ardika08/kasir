<?php

namespace App\Services\Sync;

use App\Models\Category;
use App\Models\ModifierGroup;
use App\Models\OpenBill;
use App\Models\Order;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\Transaction;
use App\Models\Unit;
use App\Models\User;
use App\Services\Catalog\CategoryService;
use App\Services\Catalog\ModifierGroupService;
use App\Services\Catalog\OrderConversionService;
use App\Services\Catalog\ProductPhotoService;
use App\Services\Catalog\StockService;
use App\Services\Checkout\CheckoutService;
use App\Services\Checkout\ModifierResolver;
use App\Services\OpenBill\OpenBillService;
use App\Support\CategorySchema;
use App\Support\ModifierSnapshot;
use App\Support\Rbac;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SyncService
{
    /**
     * Label jenis data untuk pesan 403 yang jelas.
     */
    private const TYPE_LABELS = [
        'categories' => 'kategori',
        'deleted_categories' => 'hapus kategori',
        'units' => 'satuan',
        'deleted_units' => 'hapus satuan',
        'suppliers' => 'supplier',
        'products' => 'produk',
        'stock_movements' => 'pergerakan stok',
        'deleted_products' => 'hapus produk',
        'deleted_suppliers' => 'hapus supplier',
        'transactions' => 'transaksi',
        'open_bills' => 'open bill',
        'deleted_open_bills' => 'hapus open bill',
        'modifier_groups' => 'grup pilihan',
        'deleted_modifier_groups' => 'hapus grup pilihan',
    ];

    public function __construct(
        private readonly CheckoutService $checkout,
        private readonly OpenBillService $openBills,
        private readonly StockService $stock,
        private readonly OrderConversionService $orderConversion,
        private readonly ProductPhotoService $photos,
        private readonly CategoryService $categories,
        private readonly ModifierGroupService $modifierGroups,
    ) {
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function push(array $data, User $user): array
    {
        $storeId = (string) $user->store_id;
        $categoryPayloads = $data['categories'] ?? [];
        $deletedCategories = $data['deleted_categories'] ?? [];
        $unitPayloads = $data['units'] ?? [];
        $supplierPayloads = $data['suppliers'] ?? [];
        $productPayloads = $data['products'] ?? [];
        $stockPayloads = $data['stock_movements'] ?? [];
        $transactionPayloads = $data['transactions'] ?? [];
        $openBillPayloads = $data['open_bills'] ?? [];
        $deletedUnits = $data['deleted_units'] ?? [];
        $deletedProducts = $data['deleted_products'] ?? [];
        $deletedSuppliers = $data['deleted_suppliers'] ?? [];
        $deletedOpenBills = $data['deleted_open_bills'] ?? [];
        $modifierGroupPayloads = $data['modifier_groups'] ?? [];
        $deletedModifierGroups = $data['deleted_modifier_groups'] ?? [];

        // Izin diperiksa per jenis data yang benar-benar dikirim.
        $payloadMap = [
            'categories' => $categoryPayloads,
            'deleted_categories' => $deletedCategories,
            'units' => $unitPayloads,
            'suppliers' => $supplierPayloads,
            'products' => $productPayloads,
            'stock_movements' => $stockPayloads,
            'transactions' => $transactionPayloads,
            'open_bills' => $openBillPayloads,
            'deleted_units' => $deletedUnits,
            'deleted_products' => $deletedProducts,
            'deleted_suppliers' => $deletedSuppliers,
            'deleted_open_bills' => $deletedOpenBills,
            'modifier_groups' => $modifierGroupPayloads,
            'deleted_modifier_groups' => $deletedModifierGroups,
        ];

        foreach ($payloadMap as $type => $payloads) {
            if ($payloads === []) {
                continue;
            }

            if (! Rbac::canSyncType($user, $type)) {
                $label = self::TYPE_LABELS[$type] ?? $type;

                abort(
                    403,
                    "Peran Anda tidak memiliki izin untuk sinkronisasi data {$label}.",
                );
            }
        }

        if ($categoryPayloads !== [] || $deletedCategories !== []) {
            // Sebelum migrasi kategori dijalankan: 503 agar antrean tetap menunggu, bukan gagal.
            CategorySchema::ensureReady();
        }

        if (
            $categoryPayloads === []
            && $deletedCategories === []
            && $unitPayloads === []
            && $supplierPayloads === []
            && $productPayloads === []
            && $stockPayloads === []
            && $transactionPayloads === []
            && $openBillPayloads === []
            && $deletedUnits === []
            && $deletedProducts === []
            && $deletedSuppliers === []
            && $deletedOpenBills === []
            && $modifierGroupPayloads === []
            && $deletedModifierGroups === []
        ) {
            throw ValidationException::withMessages([
                'transactions' => 'Tidak ada perubahan untuk disinkronkan.',
            ]);
        }

        $results = [
            'categories' => [],
            'deleted_categories' => [],
            'units' => [],
            'suppliers' => [],
            'products' => [],
            'stock_movements' => [],
            'transactions' => [],
            'open_bills' => [],
            'deleted_units' => [],
            'deleted_products' => [],
            'deleted_suppliers' => [],
            'deleted_open_bills' => [],
            'modifier_groups' => [],
            'deleted_modifier_groups' => [],
        ];

        DB::transaction(function () use (
            $storeId,
            $user,
            $categoryPayloads,
            $deletedCategories,
            $unitPayloads,
            $supplierPayloads,
            $productPayloads,
            $stockPayloads,
            $transactionPayloads,
            $openBillPayloads,
            $deletedUnits,
            $deletedProducts,
            $deletedSuppliers,
            $deletedOpenBills,
            $modifierGroupPayloads,
            $deletedModifierGroups,
            &$results,
        ) {
            foreach ($categoryPayloads as $index => $payload) {
                try {
                    $results['categories'][] = $this->pushCategory($storeId, $payload);
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "categories.{$index}");
                }
            }

            foreach ($unitPayloads as $index => $payload) {
                try {
                    $results['units'][] = $this->pushUnit($storeId, $payload);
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

            // Grup pilihan disimpan sebelum produk (produk bisa menunjuk grup baru);
            // product_ids grup diterapkan setelah produk (grup bisa menunjuk produk baru).
            $groupModels = [];
            foreach ($modifierGroupPayloads as $index => $payload) {
                try {
                    [$result, $groupModels[$index]] = $this->pushModifierGroup($storeId, $payload);
                    $results['modifier_groups'][$index] = $result;
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "modifier_groups.{$index}");
                }
            }

            foreach ($productPayloads as $index => $payload) {
                try {
                    $results['products'][] = $this->pushProduct($storeId, $payload);
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "products.{$index}");
                }
            }

            foreach ($modifierGroupPayloads as $index => $payload) {
                if (! is_array($payload['product_ids'] ?? null)) {
                    continue;
                }

                try {
                    if ($groupModels[$index] === null) {
                        continue;
                    }
                    // Mode longgar: produk toko ini yang sudah dihapus dilewati agar antrean tidak macet.
                    if ($this->modifierGroups->syncProductsForGroup($groupModels[$index], $payload['product_ids'], true)
                        && $results['modifier_groups'][$index]['status'] === 'existing') {
                        $results['modifier_groups'][$index]['status'] = 'updated';
                    }
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "modifier_groups.{$index}");
                }
            }
            $results['modifier_groups'] = array_values($results['modifier_groups']);

            foreach ($stockPayloads as $index => $payload) {
                try {
                    $results['stock_movements'][] = $this->pushStockMovement($storeId, $payload, $user);
                } catch (ValidationException $exception) {
                    throw $this->prefixErrors($exception, "stock_movements.{$index}");
                }
            }

            foreach ($openBillPayloads as $index => $payload) {
                try {
                    $billData = [
                        'store_id' => $storeId,
                        ...$payload,
                        // Pembuat open bill selalu pengguna dari token.
                        'user_id' => $user->id,
                    ];
                    $existing = OpenBill::withTrashed()
                        ->with('items')
                        ->where('store_id', $storeId)
                        ->whereKey($payload['id'])
                        ->first();

                    if ($existing === null) {
                        // Data offline adalah sumber kebenaran untuk pilihan produk.
                        $bill = $this->openBills->create($billData, ModifierResolver::MODE_OFFLINE);
                        $status = 'created';
                    } elseif ($existing->status === 'completed') {
                        $bill = $existing;
                        $status = 'existing';
                    } elseif (! $existing->trashed() && $this->openBillPayloadMatches($existing, $billData)) {
                        $bill = $existing;
                        $status = 'existing';
                    } else {
                        $bill = $this->openBills->update($existing, $billData, ModifierResolver::MODE_OFFLINE);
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
                if (! empty($payload['order_id'])) {
                    $results['transactions'][] = $this->convertOrderTransaction(
                        $storeId,
                        $user,
                        $payload,
                        "transactions.{$index}",
                    );

                    continue;
                }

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

                $cashierName = $this->resolveCashierName($storeId, $user, $payload);

                try {
                    if (! empty($payload['open_bill_id'])) {
                        $bill = $this->prepareOpenBillForPayment($storeId, $payload, $user);
                        $transaction = $this->openBills->complete($bill, [
                            'id' => $payload['id'] ?? null,
                            'user_id' => $user->id,
                            'cashier_name' => $cashierName,
                            'transaction_number' => $payload['transaction_number'] ?? null,
                            'occurred_at' => $payload['occurred_at'] ?? null,
                            'notes' => $payload['notes'] ?? null,
                            'payments' => $payload['payments'],
                        ]);
                    } else {
                        $transaction = $this->checkout->checkout([
                            'store_id' => $storeId,
                            ...$payload,
                            'user_id' => $user->id,
                            'cashier_name' => $cashierName,
                        ], ModifierResolver::MODE_OFFLINE);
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

            foreach ($deletedUnits as $id) {
                $results['deleted_units'][] = $this->deleteUnit($storeId, (string) $id);
            }

            foreach ($deletedCategories as $id) {
                $results['deleted_categories'][] = $this->deleteCategory($storeId, (string) $id);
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

            foreach ($deletedModifierGroups as $id) {
                $results['deleted_modifier_groups'][] = $this->deleteModifierGroup($storeId, (string) $id);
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
     *     modifier_groups: Collection<int, ModifierGroup>,
     *     stock_movements: Collection<int, StockMovement>,
     *     open_bills: Collection<int, OpenBill>,
     *     transactions: Collection<int, Transaction>,
     *     meta: array<string, mixed>
     * }
     */
    public function pull(array $data, User $user): array
    {
        $storeId = (string) $user->store_id;
        $since = null;
        $sinceId = null;
        if (isset($data['since']) && is_string($data['since']) && trim($data['since']) !== '') {
            $rawSince = trim($data['since']);
            if (str_contains($rawSince, '|')) {
                [$timestamp, $cursorId] = explode('|', $rawSince, 2);
                $since = Carbon::parse($timestamp);
                $sinceId = $cursorId;
            } else {
                $since = Carbon::parse($rawSince);
            }
        }
        $limit = (int) ($data['limit'] ?? 200);
        $snapshot = now();
        $canCatalog = Rbac::canManageCatalog($user);
        $canTransactions = Rbac::canManageTransactions($user);

        // Hanya jenis data yang boleh dilihat peran ini yang dikirim.
        // Kategori dibaca semua peran (kasir memakai tab kategori di layar Kasir).
        $categoriesReady = CategorySchema::ready();
        $categories = $categoriesReady
            ? $this->pullQuery(Category::query(), $storeId, $since, $sinceId, $snapshot, $limit)->get()
            : collect();
        $units = $this->pullQuery(Unit::query(), $storeId, $since, $sinceId, $snapshot, $limit)->get();
        // Grup pilihan dibaca semua peran (kasir butuh untuk transaksi offline);
        // grup terhapus ikut terkirim dengan deleted_at agar perangkat ikut menghapus.
        $modifierGroups = $this->pullQuery(
            ModifierGroup::withTrashed()->with(ModifierGroupService::apiRelations()),
            $storeId,
            $since,
            $sinceId,
            $snapshot,
            $limit,
        )->get();
        $suppliers = $canCatalog
            ? $this->pullQuery(Supplier::withTrashed(), $storeId, $since, $sinceId, $snapshot, $limit)->get()
            : collect();
        $products = $this->pullQuery(
            Product::withTrashed()->with(Product::apiRelations()),
            $storeId,
            $since,
            $sinceId,
            $snapshot,
            $limit,
        )->get();
        $stockMovements = $canCatalog
            ? $this->pullQuery(StockMovement::query(), $storeId, $since, $sinceId, $snapshot, $limit)->get()
            : collect();
        $openBills = $canTransactions
            ? $this->pullQuery(OpenBill::withTrashed()->with('items'), $storeId, $since, $sinceId, $snapshot, $limit)->get()
            : collect();
        $transactions = $canTransactions
            ? $this->pullQuery(
                Transaction::withTrashed()->with(['items', 'payments']),
                $storeId,
                $since,
                $sinceId,
                $snapshot,
                $limit,
            )->get()
            : collect();

        $merged = collect()
            ->merge($categories->map(fn (Category $category) => $this->sortable('category', $category)))
            ->merge($units->map(fn (Unit $unit) => $this->sortable('unit', $unit)))
            ->merge($suppliers->map(fn (Supplier $supplier) => $this->sortable('supplier', $supplier)))
            ->merge($products->map(fn (Product $product) => $this->sortable('product', $product)))
            ->merge($modifierGroups->map(fn (ModifierGroup $group) => $this->sortable('modifier_group', $group)))
            ->merge($stockMovements->map(fn (StockMovement $movement) => $this->sortable('stock_movement', $movement)))
            ->merge($openBills->map(fn (OpenBill $bill) => $this->sortable('open_bill', $bill)))
            ->merge($transactions->map(fn (Transaction $transaction) => $this->sortable('transaction', $transaction)))
            ->sortBy('sort')
            ->values();

        $selected = $merged->take($limit);
        $hasMore = $merged->count() > $limit;
        $last = $selected->last();
        $nextCursor = $last !== null
            ? ($last['model']->updated_at?->format('Y-m-d\TH:i:s.uP') ?? $snapshot->format('Y-m-d\TH:i:s.uP'))
                .'|'.$last['model']->id
            : $snapshot->format('Y-m-d\TH:i:s.uP');

        $selectedCategories = $selected->where('type', 'category')->pluck('model')->values();
        $selectedUnits = $selected->where('type', 'unit')->pluck('model')->values();
        $selectedSuppliers = $selected->where('type', 'supplier')->pluck('model')->values();
        $selectedProducts = $selected->where('type', 'product')->pluck('model')->values();
        $selectedGroups = $selected->where('type', 'modifier_group')->pluck('model')->values();
        $selectedStock = $selected->where('type', 'stock_movement')->pluck('model')->values();
        $selectedBills = $selected->where('type', 'open_bill')->pluck('model')->values();
        $selectedTransactions = $selected->where('type', 'transaction')->pluck('model')->values();

        return [
            'categories_ready' => $categoriesReady,
            'categories' => $selectedCategories,
            'units' => $selectedUnits,
            'suppliers' => $selectedSuppliers,
            'products' => $selectedProducts,
            'modifier_groups' => $selectedGroups,
            'stock_movements' => $selectedStock,
            'open_bills' => $selectedBills,
            'transactions' => $selectedTransactions,
            'meta' => [
                'since' => $since?->toIso8601String(),
                'next_cursor' => $nextCursor,
                'server_time' => $snapshot->toIso8601String(),
                'limit' => $limit,
                'has_more' => $hasMore,
                'counts' => [
                    'categories' => $selectedCategories->count(),
                    'units' => $selectedUnits->count(),
                    'suppliers' => $selectedSuppliers->count(),
                    'products' => $selectedProducts->count(),
                    'modifier_groups' => $selectedGroups->count(),
                    'stock_movements' => $selectedStock->count(),
                    'open_bills' => $selectedBills->count(),
                    'transactions' => $selectedTransactions->count(),
                ],
            ],
        ];
    }

    /**
     * Ubah pesanan WA Order menjadi transaksi lewat antrean sinkron kasir.
     *
     * @param  array<string, mixed>  $payload
     * @return array{id: string, transaction_number: string, status: string}
     */
    private function convertOrderTransaction(
        string $storeId,
        User $user,
        array $payload,
        string $prefix,
    ): array {
        $order = Order::query()
            ->where('store_id', $storeId)
            ->whereKey($payload['order_id'])
            ->first();

        if ($order === null) {
            throw ValidationException::withMessages([
                "{$prefix}.order_id" => 'Pesanan tidak ditemukan pada toko ini.',
            ]);
        }

        if ($order->transaction_id !== null) {
            $existing = Transaction::withTrashed()->find($order->transaction_id);

            if ($existing !== null) {
                return [
                    'id' => $existing->id,
                    'transaction_number' => $existing->transaction_number,
                    'status' => 'existing',
                ];
            }
        }

        // Konversi pesanan WA hanya mencatat satu metode; jangan diam-diam
        // membuang bagian pembayaran lain bila klien mengirim split.
        if (is_array($payload['payments'] ?? null) && count($payload['payments']) > 1) {
            throw ValidationException::withMessages([
                "{$prefix}.payments" => 'Pesanan WA hanya bisa dibayar dengan satu metode.',
            ]);
        }

        $payment = is_array($payload['payments'][0] ?? null) ? $payload['payments'][0] : [];
        $cashierName = $this->resolveCashierName($storeId, $user, $payload);

        try {
            $transaction = $this->orderConversion->convert($order, [
                'payment_method' => $payment['method'] ?? 'cash',
                'tendered_amount' => $payment['tendered_amount'] ?? null,
                'reference_number' => $payment['reference_number'] ?? null,
                'cashier_name' => $cashierName,
                'user_id' => $user->id,
                'transaction_number' => $payload['transaction_number'] ?? null,
            ]);
        } catch (ValidationException $exception) {
            throw $this->prefixErrors($exception, $prefix);
        }

        return [
            'id' => $transaction->id,
            'transaction_number' => $transaction->transaction_number,
            'status' => $transaction->wasRecentlyCreated ? 'created' : 'existing',
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{id: string, status: string}
     */
    private function pushCategory(string $storeId, array $payload): array
    {
        $id = (string) $payload['id'];
        $name = trim((string) $payload['name']);
        $existing = Category::query()->whereKey($id)->first();

        if ($existing !== null && $existing->store_id !== $storeId) {
            // Sama dengan pola satuan: id acak bentrok, tanpa menyebut pemiliknya.
            throw ValidationException::withMessages([
                'id' => 'ID kategori sudah digunakan.',
            ]);
        }

        if ($this->categories->nameTaken($storeId, $name, $existing?->id ?? $id)) {
            throw ValidationException::withMessages([
                'name' => 'Nama kategori sudah digunakan.',
            ]);
        }

        $sortOrder = isset($payload['sort_order']) ? (int) $payload['sort_order'] : null;

        if ($existing !== null) {
            $existing->name = $name;
            if ($sortOrder !== null) {
                $existing->sort_order = $sortOrder;
            }

            if (! $existing->isDirty()) {
                return ['id' => $id, 'status' => 'existing'];
            }

            $existing->save();

            return ['id' => $id, 'status' => 'updated'];
        }

        Category::create([
            'id' => $id,
            'store_id' => $storeId,
            'name' => $name,
            'sort_order' => $sortOrder ?? $this->categories->nextSortOrder($storeId),
        ]);

        return ['id' => $id, 'status' => 'created'];
    }

    /**
     * @return array{id: string, status: string}
     */
    private function deleteCategory(string $storeId, string $categoryId): array
    {
        $category = Category::query()
            ->where('store_id', $storeId)
            ->whereKey($categoryId)
            ->first();

        if ($category === null) {
            return ['id' => $categoryId, 'status' => 'missing'];
        }

        $this->categories->delete($category);

        return ['id' => $categoryId, 'status' => 'deleted'];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{id: string, status: string}
     */
    private function pushUnit(string $storeId, array $payload): array
    {
        $id = (string) $payload['id'];
        $name = trim((string) $payload['name']);
        $abbreviation = strtolower(trim((string) $payload['abbreviation']));
        $existing = Unit::query()->whereKey($id)->first();

        if ($existing !== null && $existing->store_id !== $storeId) {
            throw ValidationException::withMessages([
                'id' => 'ID satuan sudah digunakan.',
            ]);
        }

        $conflict = Unit::query()
            ->where('store_id', $storeId)
            ->where('abbreviation', $abbreviation)
            ->when($existing !== null, fn ($query) => $query->where('id', '!=', $id))
            ->exists();

        if ($conflict) {
            throw ValidationException::withMessages([
                'abbreviation' => 'Singkatan satuan sudah digunakan.',
            ]);
        }

        $nameConflict = Unit::query()
            ->where('store_id', $storeId)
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
            'store_id' => $storeId,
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
        if ($unitId !== null && ! Unit::query()
            ->where('store_id', $storeId)
            ->whereKey($unitId)
            ->exists()) {
            throw ValidationException::withMessages(['unit_id' => 'Satuan tidak ditemukan pada toko ini.']);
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

        // category_id milik toko lain ditolak dengan pesan yang sama seperti id yang tidak ada.
        // Klien lama tanpa category_id masih mengirim teks kategori: petakan ke kategori toko.
        $categoryId = array_key_exists('category_id', $payload)
            ? $this->categories->assertBelongsToStore($storeId, $payload['category_id'])
            : $this->categories->resolveLegacyText($storeId, $payload['category'] ?? null);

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
        $product->category_id = $categoryId;
        // Teks lama tidak lagi disimpan; kategori ditentukan lewat category_id. Sebelum
        // migrasi kategori jalan, teks klien lama disimpan agar ikut dipindah migrasi.
        $product->category = CategorySchema::ready() || array_key_exists('category_id', $payload)
            ? null
            : $this->legacyText($payload['category'] ?? null);
        $product->supplier_id = $supplierId;
        $product->price = $payload['price'];
        $product->cost_price = $payload['cost_price'] ?? 0;
        $product->min_stock = $payload['min_stock'] ?? 0;
        // Foto dikelola lewat endpoint foto; jangan hapus foto yang sudah ada
        // hanya karena payload produk lama dari perangkat lain belum memilikinya.
        $incomingImage = $payload['image_url'] ?? null;
        if (is_string($incomingImage) && trim($incomingImage) !== '') {
            $product->image_url = trim($incomingImage);
        }
        $product->is_active = $payload['is_active'] ?? true;
        $product->is_sample = $payload['is_sample'] ?? false;

        if ($existing === null) {
            $product->stock = is_numeric($payload['stock'] ?? null) ? round((float) $payload['stock'], 3) : 0;
        }

        $groupIds = $this->offlineModifierGroupIds($storeId, $payload);

        $product->save();

        if ($groupIds !== null) {
            $this->modifierGroups->syncGroupsForProduct($product, $groupIds);
        }

        if ($existing === null) {
            $this->stock->recordInitial($product);
        }

        return ['id' => $id, 'status' => $status];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{id: string, status: string}
     */
    private function pushStockMovement(string $storeId, array $payload, User $user): array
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
            $user->id,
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
    private function prepareOpenBillForPayment(string $storeId, array $payload, User $user): OpenBill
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
            'user_id' => $user->id,
            'customer_name' => $payload['customer_name'] ?? $bill?->customer_name,
            'items' => $payload['items'],
            'order_discount' => $payload['order_discount'] ?? null,
        ];

        return $bill === null
            ? $this->openBills->create($data, ModifierResolver::MODE_OFFLINE)
            : $this->openBills->update($bill, $data, ModifierResolver::MODE_OFFLINE);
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
                    'modifiers' => ModifierSnapshot::optionIds($item['modifiers'] ?? null),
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
                'modifiers' => ModifierSnapshot::optionIds($item->modifiers),
            ])
            ->sortBy(static fn (array $row): string => (string) json_encode($row))
            ->values()
            ->all();

        return $incomingItems === $existingItems;
    }

    /**
     * Grup pilihan dari perangkat (tanpa product_ids; diterapkan setelah produk).
     *
     * Payload hanya `id` + `sort_order` (tanpa name/options/min/max/product_ids/is_sample)
     * adalah upsert khusus urutan: hanya mengubah sort_order grup yang masih aktif. Grup
     * yang tidak ada / sudah dihapus dibalas `missing` tanpa dibuat atau dipulihkan.
     *
     * @param  array<string, mixed>  $payload
     * @return array{0: array{id: string, status: string}, 1: ?ModifierGroup}
     */
    private function pushModifierGroup(string $storeId, array $payload): array
    {
        $id = (string) $payload['id'];
        $existing = ModifierGroup::withTrashed()->whereKey($id)->first();

        if ($existing !== null && $existing->store_id !== $storeId) {
            throw ValidationException::withMessages([
                'id' => 'ID grup pilihan sudah digunakan.',
            ]);
        }

        $orderOnly = ! array_key_exists('name', $payload)
            && ! array_key_exists('options', $payload)
            && ! array_key_exists('min_select', $payload)
            && ! array_key_exists('max_select', $payload)
            && ! array_key_exists('product_ids', $payload)
            && ! array_key_exists('is_sample', $payload);

        if ($orderOnly) {
            if ($existing === null || $existing->trashed()) {
                return [['id' => $id, 'status' => 'missing'], null];
            }

            $result = $this->modifierGroups->save($storeId, $existing, [
                'sort_order' => $payload['sort_order'] ?? null,
            ]);

            return [[
                'id' => $id,
                'status' => $result['changed'] ? 'updated' : 'existing',
            ], $result['group']];
        }

        // Nama tetap wajib saat membuat grup baru; untuk grup lama nama boleh absen.
        if ($existing === null && ! array_key_exists('name', $payload)) {
            throw ValidationException::withMessages([
                'name' => 'Nama grup pilihan wajib diisi.',
            ]);
        }

        $data = $payload;
        unset($data['product_ids']);

        $result = $this->modifierGroups->save($storeId, $existing, $data);
        $status = $existing === null ? 'created' : ($result['changed'] ? 'updated' : 'existing');

        return [['id' => $id, 'status' => $status], $result['group']];
    }

    /**
     * @return array{id: string, status: string}
     */
    private function deleteModifierGroup(string $storeId, string $groupId): array
    {
        $group = ModifierGroup::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($groupId)
            ->first();

        if ($group === null) {
            return ['id' => $groupId, 'status' => 'missing'];
        }

        if ($group->trashed()) {
            return ['id' => $groupId, 'status' => 'existing'];
        }

        $this->modifierGroups->delete($group);

        return ['id' => $groupId, 'status' => 'deleted'];
    }

    /**
     * modifier_group_ids dari payload produk offline. Id harus milik toko ini;
     * grup yang sudah dihapus di server dilewati (perangkat bisa tertinggal),
     * bukan ditolak, agar antrean tidak macet.
     *
     * @param  array<string, mixed>  $payload
     * @return list<string>|null
     */
    private function offlineModifierGroupIds(string $storeId, array $payload): ?array
    {
        if (! array_key_exists('modifier_group_ids', $payload) || ! is_array($payload['modifier_group_ids'])) {
            return null;
        }

        $ids = array_values(array_unique(array_map('strval', $payload['modifier_group_ids'])));

        if ($ids === []) {
            return [];
        }

        $groups = ModifierGroup::withTrashed()
            ->where('store_id', $storeId)
            ->whereIn('id', $ids)
            ->get(['id', 'deleted_at'])
            ->keyBy('id');

        if ($groups->count() !== count($ids)) {
            throw ValidationException::withMessages([
                'modifier_group_ids' => 'Grup pilihan tidak ditemukan pada toko ini.',
            ]);
        }

        return array_values(array_filter(
            $ids,
            fn (string $groupId) => ! $groups->get($groupId)->trashed(),
        ));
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
    private function deleteUnit(string $storeId, string $unitId): array
    {
        $unit = Unit::query()
            ->where('store_id', $storeId)
            ->whereKey($unitId)
            ->first();

        if ($unit === null) {
            return ['id' => $unitId, 'status' => 'missing'];
        }

        $usageCount = $unit->products()->count();

        if ($usageCount > 0) {
            throw ValidationException::withMessages([
                'unit' => "Satuan \"{$unit->name}\" masih dipakai oleh {$usageCount} produk dan tidak bisa dihapus.",
            ]);
        }

        $unit->delete();

        return ['id' => $unitId, 'status' => 'deleted'];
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

        $this->photos->deleteByUrl($product->image_url, $storeId);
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

        $usageCount = Product::query()
            ->where('store_id', $storeId)
            ->where('supplier_id', $supplier->id)
            ->count();

        if ($usageCount > 0) {
            throw ValidationException::withMessages([
                'supplier' => "Supplier \"{$supplier->name}\" masih dipakai oleh {$usageCount} produk dan tidak bisa dihapus.",
            ]);
        }

        $supplier->delete();

        return ['id' => $supplierId, 'status' => 'deleted'];
    }

    /**
     * @return array{type: string, model: Category|Unit|Supplier|Product|ModifierGroup|StockMovement|OpenBill|Transaction, sort: string}
     */
    private function sortable(
        string $type,
        Category|Unit|Supplier|Product|ModifierGroup|StockMovement|OpenBill|Transaction $model,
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
        ?string $sinceId,
        Carbon $snapshot,
        int $limit,
    ): \Illuminate\Database\Eloquent\Builder {
        return $query
            ->when($storeId !== null, fn ($query) => $query->where('store_id', $storeId))
            ->where('updated_at', '<=', $snapshot)
            ->when($since !== null, function ($query) use ($since, $sinceId) {
                if ($sinceId === null) {
                    $query->where('updated_at', '>=', $since);

                    return;
                }

                $query->where(function ($query) use ($since, $sinceId) {
                    $query->where('updated_at', '>', $since)
                        ->orWhere(function ($query) use ($since, $sinceId) {
                            $query->where('updated_at', '=', $since)->where('id', '>', $sinceId);
                        });
                });
            })
            ->orderBy('updated_at')
            ->orderBy('id')
            ->limit($limit);
    }

    /**
     * Nama kasir untuk transaksi hasil sinkronisasi.
     *
     * Identitas pembuat dari antrean offline (cashier_name) hanya dipertahankan
     * bila pengguna dengan nama itu memang terdaftar di toko yang sama; selain
     * itu pakai nama pengguna dari token. user_id selalu dari token.
     *
     * @param  array<string, mixed>  $payload
     */
    private function resolveCashierName(string $storeId, User $user, array $payload): string
    {
        $requestedId = $payload['user_id'] ?? null;

        if (is_int($requestedId) || (is_string($requestedId) && ctype_digit($requestedId))) {
            $creator = User::query()
                ->where('store_id', $storeId)
                ->whereKey((int) $requestedId)
                ->first();

            if ($creator !== null) {
                return $creator->name;
            }
        }

        $requestedName = trim((string) ($payload['cashier_name'] ?? ''));

        if ($requestedName !== '') {
            $creator = User::query()
                ->where('store_id', $storeId)
                ->where('name', $requestedName)
                ->first();

            if ($creator !== null) {
                return $creator->name;
            }
        }

        return $user->name;
    }

    private function legacyText(mixed $value): ?string
    {
        $text = trim((string) ($value ?? ''));

        return $text === '' ? null : mb_substr($text, 0, 40);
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

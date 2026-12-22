<?php

namespace Tests\Feature;

use App\Models\OpenBill;
use App\Models\OpenBillItem;
use App\Models\Payment;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Store;
use App\Models\Supplier;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = Store::factory()->create()->id;
        $this->authenticate($this->storeId);
    }

    public function test_it_pushes_offline_transactions_and_open_bills_idempotently(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $payload = [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $product->id, 'qty' => 2]],
                'payments' => [[
                    'method' => 'cash',
                    'amount' => 36_000,
                    'tendered_amount' => 40_000,
                ]],
            ]],
            'open_bills' => [[
                'id' => (string) Str::uuid(),
                'customer_name' => 'Bu Sari',
                'items' => [['product_id' => $product->id, 'qty' => 1]],
            ]],
        ];

        $response = $this->postJson('/api/sync/push', $payload);

        $response->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created')
            ->assertJsonPath('data.open_bills.0.status', 'created')
            ->assertJsonPath('meta.created', 2)
            ->assertJsonPath('meta.existing', 0);

        $this->assertNotNull($response->json('data.transactions.0.transaction_number'));

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('transaction_items', 1);
        $this->assertDatabaseCount('payments', 1);
        $this->assertDatabaseCount('open_bills', 1);
        $this->assertDatabaseCount('open_bill_items', 1);

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'existing')
            ->assertJsonPath('data.open_bills.0.status', 'existing')
            ->assertJsonPath('meta.created', 0)
            ->assertJsonPath('meta.existing', 2);

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('open_bills', 1);
    }

    public function test_it_dedupes_synced_transactions_by_transaction_number(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $baseTransaction = [
            'transaction_number' => 'TRX-ABC123',
            'items' => [['product_id' => $product->id, 'qty' => 2]],
            'payments' => [[
                'method' => 'cash',
                'amount' => 36_000,
                'tendered_amount' => 40_000,
            ]],
        ];

        $first = $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                ...$baseTransaction,
            ]],
        ]);

        $first->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created')
            ->assertJsonPath('data.transactions.0.transaction_number', 'TRX-ABC123');

        $second = $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                ...$baseTransaction,
            ]],
        ]);

        $second->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'existing')
            ->assertJsonPath('data.transactions.0.transaction_number', 'TRX-ABC123');

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('transaction_items', 1);
        $this->assertSame(38, Product::findOrFail($product->id)->stock);
    }

    public function test_push_errors_are_prefixed_with_the_record_path(): void
    {
        $otherStoreProduct = Product::factory()->create([
            'store_id' => (string) Str::uuid(),
        ]);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $otherStoreProduct->id, 'qty' => 1]],
                'payments' => [['method' => 'cash', 'amount' => 18_000]],
            ]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['transactions.0.items.0.product_id']);

        $product = $this->createProduct('Kopi Susu', 18_000);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'open_bills' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => (string) Str::uuid(), 'qty' => 1]],
            ]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['open_bills.0.items.0.product_id']);

        $this->assertDatabaseCount('open_bills', 0);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['transactions']);

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->postJson('/api/sync/push', [
            'transactions' => [],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['transactions'])
            ->assertJsonMissingPath('errors.store_id');

        $this->postJson('/api/sync/push', [
            'store_id' => 'bukan-uuid',
            'transactions' => [],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);
    }

    public function test_pull_returns_store_data_with_items_and_soft_deletes(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $otherStoreProduct = Product::factory()->create([
            'store_id' => (string) Str::uuid(),
            'name' => 'Produk Toko Lain',
        ]);

        $transaction = Transaction::factory()->create(['store_id' => $this->storeId]);
        TransactionItem::factory()->create(['transaction_id' => $transaction->id]);
        Payment::factory()->create(['transaction_id' => $transaction->id, 'method' => 'cash']);

        $bill = OpenBill::factory()->create([
            'store_id' => $this->storeId,
            'customer_name' => 'Bu Sari',
        ]);
        OpenBillItem::factory()->create(['open_bill_id' => $bill->id]);

        $deletedProduct = $this->createProduct('Produk Dihapus', 10_000);
        $deletedProduct->delete();
        $this->setUpdatedAt($deletedProduct, now()->subMinute());

        $deletedTransaction = Transaction::factory()->create(['store_id' => $this->storeId]);
        $deletedTransaction->delete();
        $this->setUpdatedAt($deletedTransaction, now()->subMinute());

        $response = $this->getJson('/api/sync/pull?'.http_build_query([
            'store_id' => $this->storeId,
        ]));

        $response->assertOk()
            ->assertJsonPath('meta.has_more', false)
            ->assertJsonPath('meta.counts.transactions', 2)
            ->assertJsonPath('meta.counts.open_bills', 1)
            ->assertJsonPath('meta.counts.products', 2);

        $productIds = collect($response->json('data.products'))->pluck('id');
        $this->assertTrue($productIds->contains($product->id));
        $this->assertTrue($productIds->contains($deletedProduct->id));
        $this->assertFalse($productIds->contains($otherStoreProduct->id));

        $deleted = collect($response->json('data.products'))->firstWhere('id', $deletedProduct->id);
        $this->assertNotNull($deleted['deleted_at']);

        $transactionData = collect($response->json('data.transactions'))
            ->firstWhere('id', $transaction->id);
        $deletedTransactionData = collect($response->json('data.transactions'))
            ->firstWhere('id', $deletedTransaction->id);

        $this->assertCount(1, $transactionData['items']);
        $this->assertCount(1, $transactionData['payments']);
        $this->assertNotNull($deletedTransactionData['deleted_at']);
        $this->assertCount(1, $response->json('data.open_bills.0.items'));
        $this->assertNotNull($response->json('meta.next_cursor'));
    }

    public function test_pull_filters_by_since_cursor(): void
    {
        $older = $this->createProduct('Produk Lama', 10_000);
        $newer = $this->createProduct('Produk Baru', 20_000);

        $this->setUpdatedAt($older, now()->subMinutes(40));
        $this->setUpdatedAt($newer, now()->subMinutes(20));

        $since = now()->subMinutes(30)->toIso8601String();

        $response = $this->getJson('/api/sync/pull?'.http_build_query([
            'store_id' => $this->storeId,
            'since' => $since,
        ]));

        $response->assertOk()
            ->assertJsonPath('meta.counts.products', 1)
            ->assertJsonPath('data.products.0.name', 'Produk Baru');
    }

    public function test_pull_paginates_until_all_records_are_collected(): void
    {
        $products = collect();
        $base = now()->subMinutes(50);

        foreach (['A', 'B', 'C'] as $index => $name) {
            $product = $this->createProduct('Produk '.$name, 10_000);
            $this->setUpdatedAt($product, $base->copy()->addMinutes($index));
            $products->push($product);
        }

        $collected = collect();
        $since = null;
        $calls = 0;

        do {
            $query = ['store_id' => $this->storeId, 'limit' => 2];
            if ($since !== null) {
                $query['since'] = $since;
            }

            $response = $this->getJson('/api/sync/pull?'.http_build_query($query));
            $response->assertOk();

            $collected = $collected->merge(
                collect($response->json('data.products'))->pluck('id'),
            )->unique();

            $since = $response->json('meta.next_cursor');
            $calls++;
        } while ($response->json('meta.has_more') && $calls < 10);

        $this->assertTrue($collected->sort()->values()->all() === $products->pluck('id')->sort()->values()->all());
        $this->assertLessThan(10, $calls);
    }

    public function test_pull_validates_parameters(): void
    {
        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson('/api/sync/pull')->assertOk();

        $this->getJson('/api/sync/pull?store_id=bukan-uuid')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);

        $this->getJson('/api/sync/pull?'.http_build_query([
            'store_id' => $this->storeId,
            'since' => 'bukan-tanggal',
            'limit' => 501,
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['since', 'limit']);
    }

    public function test_it_syncs_open_bill_updates_deletes_restore_and_idempotent_completion(): void
    {
        $product = $this->createProduct('Telur', 20_000);
        $billId = (string) Str::uuid();

        $createPayload = [
            'id' => $billId,
            'customer_name' => null,
            'items' => [[
                'product_id' => $product->id,
                'qty' => 0.5,
                'unit_name' => 'kg',
                'discount' => ['type' => 'nominal', 'value' => 1_000],
            ]],
            'order_discount' => ['type' => 'percent', 'value' => 10],
        ];

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'open_bills' => [$createPayload],
        ])
            ->assertOk()
            ->assertJsonPath('data.open_bills.0.id', $billId)
            ->assertJsonPath('data.open_bills.0.status', 'created');

        $bill = OpenBill::with('items')->findOrFail($billId);
        $this->assertSame(8_100.0, (float) $bill->total);
        $this->assertSame(0.5, (float) $bill->items->first()->qty);
        $this->assertSame(40, (int) $product->fresh()->stock);
        $this->assertDatabaseCount('transactions', 0);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'open_bills' => [$createPayload],
        ])
            ->assertOk()
            ->assertJsonPath('data.open_bills.0.status', 'existing');

        $updatePayload = [
            'id' => $billId,
            'customer_name' => 'Bu Sari',
            'items' => [[
                'product_id' => $product->id,
                'qty' => 0.5,
                'unit_name' => 'kg',
                'discount' => ['type' => 'percent', 'value' => 10],
            ]],
            'order_discount' => ['type' => 'nominal', 'value' => 500],
        ];

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'open_bills' => [$updatePayload],
        ])
            ->assertOk()
            ->assertJsonPath('data.open_bills.0.status', 'updated');

        $bill = OpenBill::with('items')->findOrFail($billId);
        $this->assertSame('Bu Sari', $bill->customer_name);
        $this->assertSame(8_500.0, (float) $bill->total);
        $this->assertSame('percent', $bill->items->first()->discount_type);
        $this->assertSame('nominal', $bill->order_discount_type);
        $this->assertDatabaseCount('open_bill_items', 1);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_open_bills' => [$billId],
        ])
            ->assertOk()
            ->assertJsonPath('data.deleted_open_bills.0.id', $billId)
            ->assertJsonPath('data.deleted_open_bills.0.status', 'deleted');

        $this->assertSoftDeleted('open_bills', ['id' => $billId]);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_open_bills' => [$billId],
        ])
            ->assertOk()
            ->assertJsonPath('data.deleted_open_bills.0.status', 'existing');

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'open_bills' => [$createPayload],
        ])
            ->assertOk()
            ->assertJsonPath('data.open_bills.0.status', 'updated');

        $restored = OpenBill::with('items')->withTrashed()->findOrFail($billId);
        $this->assertNull($restored->deleted_at);
        $this->assertNull($restored->customer_name);
        $this->assertSame(8_100.0, (float) $restored->total);
        $this->assertSame(0.5, (float) $restored->items->first()->qty);

        $transactionId = (string) Str::uuid();
        $paymentPayload = [
            'id' => $transactionId,
            'open_bill_id' => $billId,
            'transaction_number' => 'TRX-BILL01',
            'source' => 'open_bill',
            'items' => [[
                'product_id' => $product->id,
                'qty' => 0.5,
                'unit_name' => 'kg',
                'discount' => ['type' => 'nominal', 'value' => 1_000],
            ]],
            'order_discount' => ['type' => 'percent', 'value' => 10],
            'payments' => [[
                'method' => 'cash',
                'amount' => 8_100,
                'tendered_amount' => 10_000,
            ]],
        ];

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [$paymentPayload],
        ])
            ->assertOk()
            ->assertJsonPath('data.transactions.0.id', $transactionId)
            ->assertJsonPath('data.transactions.0.status', 'created');

        $transaction = Transaction::with(['items', 'payments'])->findOrFail($transactionId);
        $this->assertSame('open_bill', $transaction->source);
        $this->assertSame(8_100.0, (float) $transaction->total);
        $this->assertSame(1_900.0, (float) $transaction->change_total);
        $this->assertSame(39.5, $product->fresh()->stock);

        $bill = OpenBill::findOrFail($billId);
        $this->assertSame('completed', $bill->status);
        $this->assertSame($transactionId, $bill->completed_transaction_id);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [$paymentPayload],
        ])
            ->assertOk()
            ->assertJsonPath('data.transactions.0.id', $transactionId)
            ->assertJsonPath('data.transactions.0.status', 'existing');

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                ...$paymentPayload,
                'id' => (string) Str::uuid(),
                'transaction_number' => 'TRX-BILL02',
            ]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['transactions.0.open_bill_id']);

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('payments', 1);
        $this->assertDatabaseCount('stock_movements', 1);
        $this->assertSame(39.5, $product->fresh()->stock);

        $movement = StockMovement::firstOrFail();
        $this->assertSame('sale', $movement->type);
        $this->assertSame(-0.5, $movement->quantity);
        $this->assertSame('open_bill', $movement->reference_type);
        $this->assertSame($transactionId, $movement->reference_id);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_open_bills' => [$billId],
        ])
            ->assertOk()
            ->assertJsonPath('data.deleted_open_bills.0.status', 'existing');

        $this->assertSame('completed', OpenBill::findOrFail($billId)->status);
    }

    public function test_paying_an_open_bill_records_the_paid_items_not_the_saved_ones(): void
    {
        $coffee = $this->createProduct('Kopi', 18_000);
        $tea = $this->createProduct('Teh', 8_000);
        $billId = $this->pushOpenBill($coffee);

        // Kasir menambah Teh lalu langsung membayar tanpa menyimpan ulang bill.
        $payload = $this->openBillPayment($billId, [
            ['product_id' => $coffee->id, 'qty' => 1, 'unit_price' => 18_000],
            ['product_id' => $tea->id, 'qty' => 2, 'unit_price' => 8_000],
        ], 34_000);

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        $transaction = Transaction::with('items')->sole();
        $this->assertSame(34_000.0, (float) $transaction->total);
        $this->assertSame('Bu Sari', $transaction->customer_name);
        $this->assertCount(2, $transaction->items);
        $this->assertSame(39, (int) $coffee->fresh()->stock);
        $this->assertSame(38, (int) $tea->fresh()->stock);
        $this->assertSame('completed', OpenBill::findOrFail($billId)->status);
    }

    public function test_paying_an_open_bill_with_swapped_items_of_equal_total_is_recorded_correctly(): void
    {
        $coffee = $this->createProduct('Kopi', 18_000);
        $other = $this->createProduct('Matcha', 18_000);
        $billId = $this->pushOpenBill($coffee);

        $this->postJson('/api/sync/push', $this->openBillPayment($billId, [
            ['product_id' => $other->id, 'qty' => 1, 'unit_price' => 18_000],
        ], 18_000))->assertOk();

        $this->assertSame($other->id, Transaction::with('items')->sole()->items->sole()->product_id);
        $this->assertSame(40, (int) $coffee->fresh()->stock);
        $this->assertSame(39, (int) $other->fresh()->stock);
    }

    public function test_paying_an_open_bill_missing_or_deleted_on_server_still_records_the_sale_once(): void
    {
        $coffee = $this->createProduct('Kopi', 18_000);
        $deletedId = $this->pushOpenBill($coffee);
        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_open_bills' => [$deletedId],
        ])->assertOk();

        foreach ([$deletedId, (string) Str::uuid()] as $billId) {
            $payload = $this->openBillPayment($billId, [
                ['product_id' => $coffee->id, 'qty' => 1, 'unit_price' => 18_000],
            ], 18_000);

            $this->postJson('/api/sync/push', $payload)
                ->assertOk()
                ->assertJsonPath('data.transactions.0.status', 'created');
            $this->postJson('/api/sync/push', $payload)
                ->assertOk()
                ->assertJsonPath('data.transactions.0.status', 'existing');

            $this->assertSame('completed', OpenBill::findOrFail($billId)->status);
        }

        $this->assertDatabaseCount('transactions', 2);
        $this->assertSame(38, (int) $coffee->fresh()->stock);
    }

    public function test_second_payment_of_a_completed_open_bill_is_rejected_visibly(): void
    {
        $coffee = $this->createProduct('Kopi', 18_000);
        $billId = $this->pushOpenBill($coffee);
        $items = [['product_id' => $coffee->id, 'qty' => 1, 'unit_price' => 18_000]];

        $this->postJson('/api/sync/push', $this->openBillPayment($billId, $items, 18_000))->assertOk();
        $this->postJson('/api/sync/push', $this->openBillPayment($billId, $items, 18_000))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['transactions.0.open_bill_id']);

        $this->assertDatabaseCount('transactions', 1);
        $this->assertSame(39, (int) $coffee->fresh()->stock);
    }

    private function pushOpenBill(Product $product): string
    {
        $billId = (string) Str::uuid();

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'open_bills' => [[
                'id' => $billId,
                'customer_name' => 'Bu Sari',
                'items' => [['product_id' => $product->id, 'qty' => 1]],
            ]],
        ])->assertOk();

        return $billId;
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<string, mixed>
     */
    private function openBillPayment(string $billId, array $items, int $amount): array
    {
        return [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'open_bill_id' => $billId,
                'transaction_number' => 'TRX-'.Str::upper(Str::random(6)),
                'source' => 'open_bill',
                'items' => $items,
                'payments' => [['method' => 'cash', 'amount' => $amount, 'tendered_amount' => $amount]],
            ]],
        ];
    }

    public function test_it_pushes_catalog_changes_and_stock_movements_idempotently(): void
    {
        $unitId = (string) Str::uuid();
        $supplierId = (string) Str::uuid();
        $productId = (string) Str::uuid();
        $movementId = (string) Str::uuid();

        $payload = [
            'store_id' => $this->storeId,
            'units' => [
                ['id' => $unitId, 'name' => 'Mililiter', 'abbreviation' => 'ml'],
            ],
            'suppliers' => [
                [
                    'id' => $supplierId,
                    'name' => 'CV Baru Sejahtera',
                    'contact' => '0812-9999-0000',
                    'notes' => 'Pemasok minuman.',
                ],
            ],
            'products' => [
                [
                    'id' => $productId,
                    'name' => 'Susu Segar',
                    'sku' => 'SYNC-001',
                    'price' => 12_000,
                    'cost_price' => 8_000,
                    'stock' => 0,
                    'min_stock' => 3,
                    'unit_id' => $unitId,
                    'supplier_id' => $supplierId,
                ],
            ],
            'stock_movements' => [
                [
                    'id' => $movementId,
                    'product_id' => $productId,
                    'type' => 'restock',
                    'quantity' => 5,
                    'notes' => 'Stok awal dari perangkat',
                ],
            ],
        ];

        $response = $this->postJson('/api/sync/push', $payload);

        $response->assertOk()
            ->assertJsonPath('data.units.0.status', 'created')
            ->assertJsonPath('data.suppliers.0.status', 'created')
            ->assertJsonPath('data.products.0.status', 'created')
            ->assertJsonPath('data.stock_movements.0.status', 'created')
            ->assertJsonPath('meta.created', 4);

        $this->assertSame(5, Product::findOrFail($productId)->stock);
        $this->assertDatabaseHas('units', ['id' => $unitId, 'abbreviation' => 'ml']);
        $this->assertDatabaseHas('suppliers', ['id' => $supplierId, 'store_id' => $this->storeId]);
        $this->assertDatabaseHas('stock_movements', [
            'id' => $movementId,
            'product_id' => $productId,
            'type' => 'restock',
            'quantity' => 5,
            'stock_after' => 5,
        ]);

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.units.0.status', 'updated')
            ->assertJsonPath('data.suppliers.0.status', 'updated')
            ->assertJsonPath('data.products.0.status', 'updated')
            ->assertJsonPath('data.stock_movements.0.status', 'existing');

        $this->assertSame(5, Product::findOrFail($productId)->stock);
        $this->assertSame(1, StockMovement::where('product_id', $productId)->count());

        $pull = $this->getJson('/api/sync/pull?'.http_build_query([
            'store_id' => $this->storeId,
        ]));

        $pull->assertOk()
            ->assertJsonPath('meta.counts.units', 9)
            ->assertJsonPath('meta.counts.suppliers', 1)
            ->assertJsonPath('meta.counts.products', 1)
            ->assertJsonPath('meta.counts.stock_movements', 1)
            ->assertJsonPath('data.products.0.unit_name', 'Mililiter')
            ->assertJsonPath('data.products.0.supplier_name', 'CV Baru Sejahtera')
            ->assertJsonPath('data.stock_movements.0.type', 'restock');
    }

    public function test_it_pushes_catalog_deletions(): void
    {
        $supplier = Supplier::factory()->create(['store_id' => $this->storeId]);
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'supplier_id' => $supplier->id,
        ]);

        $response = $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_products' => [$product->id],
            'deleted_suppliers' => [$supplier->id],
        ]);

        $response->assertOk()
            ->assertJsonPath('data.deleted_products.0.status', 'deleted')
            ->assertJsonPath('data.deleted_suppliers.0.status', 'deleted');

        $this->assertSoftDeleted('products', ['id' => $product->id]);
        $this->assertSoftDeleted('suppliers', ['id' => $supplier->id]);
        $this->assertSame($supplier->id, $product->fresh()->supplier_id);
    }

    public function test_it_rejects_deleting_a_supplier_still_used_by_products(): void
    {
        $supplier = Supplier::factory()->create(['store_id' => $this->storeId]);
        Product::factory()->create([
            'store_id' => $this->storeId,
            'supplier_id' => $supplier->id,
        ]);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_suppliers' => [$supplier->id],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['supplier']);

        $this->assertDatabaseHas('suppliers', ['id' => $supplier->id, 'deleted_at' => null]);
    }

    public function test_it_deletes_unused_units_and_rejects_used_units(): void
    {
        $used = Unit::where('store_id', $this->storeId)->where('abbreviation', 'pcs')->firstOrFail();
        Product::factory()->create([
            'store_id' => $this->storeId,
            'unit_id' => $used->id,
        ]);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_units' => [$used->id],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['unit']);

        $this->assertDatabaseHas('units', ['id' => $used->id]);

        $unused = Unit::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Lusin',
            'abbreviation' => 'lusin',
        ]);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'deleted_units' => [$unused->id],
        ])
            ->assertOk()
            ->assertJsonPath('data.deleted_units.0.status', 'deleted');

        $this->assertDatabaseMissing('units', ['id' => $unused->id]);
    }

    private function createProduct(string $name, int $price): Product
    {
        return Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => $name,
            'price' => $price,
            'stock' => 40,
        ]);
    }

    private function setUpdatedAt(object $model, Carbon $time): void
    {
        DB::table($model->getTable())
            ->where('id', $model->id)
            ->update(['updated_at' => $time]);

        $model->refresh();
    }
}

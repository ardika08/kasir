<?php

namespace Tests\Feature;

use App\Models\OpenBill;
use App\Models\User;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Illuminate\Support\Str;
use Tests\TestCase;

class OpenBillEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = (string) Str::uuid();
        $this->authenticate($this->storeId, User::ROLE_OWNER, 'Dewi');
    }

    public function test_it_creates_an_open_bill_with_items_and_discounts(): void
    {
        $coffee = $this->createProduct('Kopi Susu Gula Aren', 18_000);
        $rice = $this->createProduct('Nasi Goreng Spesial', 25_000);

        $response = $this->postJson('/api/open-bills', $this->billPayload([
            'customer_name' => 'Bu Sari',
            'items' => [
                [
                    'product_id' => $coffee->id,
                    'qty' => 2,
                    'discount' => ['type' => 'nominal', 'value' => 5_000],
                ],
                [
                    'product_id' => $rice->id,
                    'qty' => 1,
                    'discount' => ['type' => 'percent', 'value' => 10],
                ],
            ],
            'order_discount' => ['type' => 'percent', 'value' => 5],
        ]));

        $response->assertCreated()
            ->assertJsonPath('data.customer_name', 'Bu Sari')
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.subtotal', 61_000)
            ->assertJsonPath('data.item_discount_total', 7_500)
            ->assertJsonPath('data.order_discount_amount', 2_675)
            ->assertJsonPath('data.total', 50_825)
            ->assertJsonPath('data.item_count', 3)
            ->assertJsonCount(2, 'data.items');

        $this->assertSame(36, strlen($response->json('data.id')));
        $this->assertDatabaseCount('open_bills', 1);
        $this->assertDatabaseCount('open_bill_items', 2);
    }

    public function test_it_is_idempotent_with_a_client_provided_id(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $id = (string) Str::uuid();

        $payload = $this->billPayload([
            'id' => $id,
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ]);

        $this->postJson('/api/open-bills', $payload)
            ->assertCreated()
            ->assertJsonPath('data.id', $id);

        $this->postJson('/api/open-bills', $payload)
            ->assertOk()
            ->assertJsonPath('data.id', $id);

        $this->assertDatabaseCount('open_bills', 1);
        $this->assertDatabaseCount('open_bill_items', 1);
    }

    public function test_it_lists_open_bills_for_a_store_with_filter_and_limit(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $this->createBill('Bu Sari', $product);
        $this->createBill('Pak Budi', $product);

        OpenBill::factory()->create([
            'store_id' => $this->storeId,
            'customer_name' => 'Bu Selesai',
            'status' => 'completed',
        ]);
        OpenBill::factory()->create([
            'store_id' => (string) Str::uuid(),
            'customer_name' => 'Toko Lain',
        ]);

        $response = $this->getJson($this->listUrl());
        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.count', 2)
            ->assertJsonPath('meta.status', 'open');

        foreach ($response->json('data') as $bill) {
            $this->assertNotSame('Toko Lain', $bill['customer_name']);
            $this->assertSame('open', $bill['status']);
            $this->assertSame(1, $bill['item_count']);
        }

        $this->getJson($this->listUrl(['q' => 'Sari']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.customer_name', 'Bu Sari');

        $this->getJson($this->listUrl(['status' => 'completed']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.customer_name', 'Bu Selesai');

        $this->getJson($this->listUrl(['limit' => 1]))
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_it_shows_an_open_bill_with_items(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $billId = $this->createBill('Bu Sari', $product)->json('data.id');

        $this->getJson("/api/open-bills/{$billId}?store_id={$this->storeId}")
            ->assertOk()
            ->assertJsonPath('data.id', $billId)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.product_name', 'Kopi Susu');

        $this->getJson('/api/open-bills/'.$billId.'?store_id='.(string) Str::uuid())
            ->assertNotFound();

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson("/api/open-bills/{$billId}")
            ->assertOk()
            ->assertJsonPath('data.id', $billId);
    }

    public function test_it_completes_an_open_bill_and_creates_a_transaction(): void
    {
        $coffee = $this->createProduct('Kopi Susu', 18_000);
        $rice = $this->createProduct('Nasi Goreng', 25_000);

        $billResponse = $this->createBill('Bu Sari', $coffee, [
            'items' => [
                ['product_id' => $coffee->id, 'qty' => 2],
                ['product_id' => $rice->id, 'qty' => 1],
            ],
        ]);

        $billId = $billResponse->json('data.id');
        $total = $billResponse->json('data.total');
        $this->assertSame(61_000, $total);

        $payload = [
            'store_id' => $this->storeId,
            'cashier_name' => 'Dewi',
            'payments' => [
                ['method' => 'cash', 'amount' => $total, 'tendered_amount' => $total + 5_000],
            ],
        ];

        $response = $this->postJson("/api/open-bills/{$billId}/complete", $payload);

        $response->assertCreated()
            ->assertJsonPath('data.total', $total)
            ->assertJsonPath('data.source', 'open_bill')
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.customer_name', 'Bu Sari')
            ->assertJsonPath('data.cashier_name', 'Dewi')
            ->assertJsonPath('data.change_total', 5_000)
            ->assertJsonCount(2, 'data.items')
            ->assertJsonCount(1, 'data.payments');

        $transactionId = $response->json('data.id');

        $bill = OpenBill::findOrFail($billId);
        $this->assertSame('completed', $bill->status);
        $this->assertSame($transactionId, $bill->completed_transaction_id);
        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('transaction_items', 2);
        $this->assertDatabaseCount('payments', 1);

        $this->postJson("/api/open-bills/{$billId}/complete", $payload)
            ->assertOk()
            ->assertJsonPath('data.id', $transactionId);

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('payments', 1);
    }

    public function test_completing_an_open_bill_decrements_stock_and_records_sale(): void
    {
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 5,
        ]);

        $billId = $this->createBill('Bu Sari', $product, [
            'items' => [['product_id' => $product->id, 'qty' => 2]],
        ])->json('data.id');

        $response = $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
            'payments' => [['method' => 'cash', 'amount' => 36_000]],
        ]);

        $response->assertCreated();

        $this->assertSame(3, $product->fresh()->stock);

        $movement = StockMovement::firstOrFail();
        $this->assertSame('sale', $movement->type);
        $this->assertSame(-2, $movement->quantity);
        $this->assertSame(5, $movement->stock_before);
        $this->assertSame(3, $movement->stock_after);
        $this->assertSame('open_bill', $movement->reference_type);
        $this->assertSame($response->json('data.id'), $movement->reference_id);
    }

    public function test_it_rejects_payment_mismatch_and_keeps_bill_open(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $billId = $this->createBill('Bu Sari', $product)->json('data.id');

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
            'payments' => [['method' => 'cash', 'amount' => 10_000]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payments']);

        $this->assertSame('open', OpenBill::findOrFail($billId)->status);
        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_it_rejects_completing_a_cancelled_bill(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $billId = $this->createBill('Bu Sari', $product)->json('data.id');

        OpenBill::findOrFail($billId)->update(['status' => 'cancelled']);

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_it_can_complete_an_open_bill_after_product_becomes_inactive(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $billId = $this->createBill('Bu Sari', $product)->json('data.id');

        $product->update(['is_active' => false]);

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
            'payments' => [['method' => 'qris', 'amount' => 18_000]],
        ])->assertCreated();

        $transaction = Transaction::with('items')->firstOrFail();
        $this->assertSame('Kopi Susu', $transaction->items->first()->product_name);
    }

    public function test_it_validates_store_and_completion_payload(): void
    {
        $this->postJson('/api/open-bills', [
            'items' => [],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items']);

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson('/api/open-bills')
            ->assertOk();

        $product = $this->createProduct('Kopi Susu', 18_000);
        $billId = $this->createBill('Bu Sari', $product)->json('data.id');

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payments']);

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
            'payments' => [['method' => 'bitcoin', 'amount' => 18_000]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payments.0.method']);
    }

    public function test_it_updates_deletes_and_restores_an_open_bill_with_decimal_discounts_and_empty_name(): void
    {
        $product = $this->createProduct('Telur', 20_000);
        $billId = (string) Str::uuid();

        $createPayload = $this->billPayload([
            'id' => $billId,
            'customer_name' => '',
            'items' => [[
                'product_id' => $product->id,
                'qty' => 0.5,
                'unit_name' => 'kg',
                'discount' => ['type' => 'nominal', 'value' => 1_000],
            ]],
            'order_discount' => ['type' => 'percent', 'value' => 10],
        ]);

        $created = $this->postJson('/api/open-bills', $createPayload);

        $created->assertCreated()
            ->assertJsonPath('data.id', $billId)
            ->assertJsonPath('data.total', 8_100)
            ->assertJsonPath('data.items.0.qty', 0.5)
            ->assertJsonPath('data.items.0.discount_type', 'nominal')
            ->assertJsonPath('data.items.0.discount_value', 1_000)
            ->assertJsonPath('data.order_discount_type', 'percent')
            ->assertJsonPath('data.order_discount_value', 10);

        $this->assertNull($created->json('data.customer_name'));

        $updatePayload = $this->billPayload([
            'customer_name' => 'Bu Sari',
            'items' => [[
                'product_id' => $product->id,
                'qty' => 0.5,
                'unit_name' => 'kg',
                'discount' => ['type' => 'percent', 'value' => 10],
            ]],
            'order_discount' => ['type' => 'nominal', 'value' => 500],
        ]);

        $this->putJson("/api/open-bills/{$billId}", $updatePayload)
            ->assertOk()
            ->assertJsonPath('data.customer_name', 'Bu Sari')
            ->assertJsonPath('data.total', 8_500)
            ->assertJsonPath('data.items.0.qty', 0.5)
            ->assertJsonPath('data.items.0.discount_type', 'percent')
            ->assertJsonPath('data.items.0.discount_value', 10)
            ->assertJsonPath('data.order_discount_type', 'nominal')
            ->assertJsonPath('data.order_discount_value', 500);

        $this->assertDatabaseCount('open_bill_items', 1);

        $this->deleteJson("/api/open-bills/{$billId}", ['store_id' => $this->storeId])
            ->assertOk()
            ->assertJsonPath('data.id', $billId)
            ->assertJsonPath('data.status', 'deleted');

        $this->assertSoftDeleted('open_bills', ['id' => $billId]);

        // Memulihkan lewat update/upsert memakai id yang sama (dipakai Urungkan).
        $this->putJson("/api/open-bills/{$billId}", $createPayload)
            ->assertOk()
            ->assertJsonPath('data.id', $billId)
            ->assertJsonPath('data.total', 8_100)
            ->assertJsonPath('data.items.0.qty', 0.5)
            ->assertJsonPath('data.order_discount_type', 'percent');

        $restored = OpenBill::withTrashed()->findOrFail($billId);
        $this->assertNull($restored->deleted_at);
        $this->assertNull($restored->customer_name);

        $this->putJson("/api/open-bills/{$billId}", [
            ...$updatePayload,
            'store_id' => (string) Str::uuid(),
        ])->assertNotFound();

        $this->deleteJson("/api/open-bills/{$billId}", ['store_id' => (string) Str::uuid()])
            ->assertNotFound();
    }

    public function test_it_rejects_updating_or_deleting_a_completed_bill(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $billId = $this->createBill('Bu Sari', $product)->json('data.id');

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
        ])->assertCreated();

        $this->putJson("/api/open-bills/{$billId}", $this->billPayload([
            'customer_name' => 'Nama Baru',
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->deleteJson("/api/open-bills/{$billId}", ['store_id' => $this->storeId])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $bill = OpenBill::findOrFail($billId);
        $this->assertSame('completed', $bill->status);
        $this->assertSame('Bu Sari', $bill->customer_name);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function billPayload(array $overrides = []): array
    {
        return [
            'store_id' => $this->storeId,
            ...$overrides,
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function createBill(
        string $customerName,
        Product $product,
        array $overrides = [],
    ): TestResponse {
        return $this->postJson('/api/open-bills', $this->billPayload([
            'customer_name' => $customerName,
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            ...$overrides,
        ]));
    }

    /**
     * @param  array<string, string|int>  $params
     */
    private function listUrl(array $params = []): string
    {
        return '/api/open-bills?'.http_build_query([
            'store_id' => $this->storeId,
            ...$params,
        ]);
    }

    private function createProduct(string $name, int $price): Product
    {
        return Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => $name,
            'price' => $price,
            'stock' => 50,
        ]);
    }
}

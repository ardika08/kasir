<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CheckoutEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = (string) Str::uuid();
        $this->authenticate($this->storeId);
    }

    public function test_it_creates_a_transaction_with_items_totals_and_payment(): void
    {
        $coffee = $this->createProduct('Kopi Susu Gula Aren', 18_000);
        $rice = $this->createProduct('Nasi Goreng Spesial', 25_000);

        $response = $this->postJson('/api/transactions', $this->payload([
            'items' => [
                [
                    'product_id' => $coffee->id,
                    'qty' => 2,
                    'discount' => ['type' => 'nominal', 'value' => 6_000],
                ],
                [
                    'product_id' => $rice->id,
                    'qty' => 1,
                    'discount' => ['type' => 'percent', 'value' => 10],
                ],
            ],
            'order_discount' => ['type' => 'percent', 'value' => 5],
            'payments' => [
                ['method' => 'cash', 'amount' => 49_875, 'tendered_amount' => 50_000],
            ],
        ]));

        $response->assertCreated()
            ->assertJsonPath('data.subtotal', 61_000)
            ->assertJsonPath('data.item_discount_total', 8_500)
            ->assertJsonPath('data.order_discount_amount', 2_625)
            ->assertJsonPath('data.discount_total', 11_125)
            ->assertJsonPath('data.total', 49_875)
            ->assertJsonPath('data.paid_total', 49_875)
            ->assertJsonPath('data.change_total', 125)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonCount(2, 'data.items')
            ->assertJsonCount(1, 'data.payments')
            ->assertJsonPath('data.items.0.product_name', 'Kopi Susu Gula Aren')
            ->assertJsonPath('data.items.0.subtotal', 30_000)
            ->assertJsonPath('data.items.1.subtotal', 22_500)
            ->assertJsonPath('data.payments.0.method', 'cash')
            ->assertJsonPath('data.payments.0.tendered_amount', 50_000)
            ->assertJsonPath('data.payments.0.change_amount', 125);

        $this->assertMatchesRegularExpression(
            '/^TRX-\d{8}-[A-Z0-9]{6}$/',
            $response->json('data.transaction_number'),
        );

        $this->assertSame(36, strlen($response->json('data.id')));
        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('transaction_items', 2);
        $this->assertDatabaseCount('payments', 1);
    }

    public function test_it_stores_customer_and_cashier_names(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $this->postJson('/api/transactions', $this->payload([
            'customer_name' => 'Bu Sari',
            'cashier_name' => 'Andi',
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
        ]))
            ->assertCreated()
            ->assertJsonPath('data.customer_name', 'Bu Sari')
            ->assertJsonPath('data.cashier_name', 'Andi');

        $this->assertDatabaseHas('transactions', [
            'customer_name' => 'Bu Sari',
            'cashier_name' => 'Andi',
        ]);
    }

    public function test_checkout_decrements_stock_and_records_sale_movement(): void
    {
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 5,
        ]);

        $response = $this->postJson('/api/transactions', $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 2]],
            'payments' => [['method' => 'cash', 'amount' => 36_000]],
        ]));

        $response->assertCreated();
        $this->assertSame(3, $product->fresh()->stock);

        $movement = StockMovement::firstOrFail();
        $this->assertSame('sale', $movement->type);
        $this->assertSame(-2, $movement->quantity);
        $this->assertSame(5, $movement->stock_before);
        $this->assertSame(3, $movement->stock_after);
        $this->assertSame('transaction', $movement->reference_type);
        $this->assertSame($response->json('data.id'), $movement->reference_id);
    }

    public function test_checkout_rejects_insufficient_stock(): void
    {
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'price' => 18_000,
            'stock' => 1,
        ]);

        $this->postJson('/api/transactions', $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 2]],
            'payments' => [['method' => 'cash', 'amount' => 36_000]],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);

        $this->assertSame(1, $product->fresh()->stock);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_it_uses_client_unit_price_for_offline_sales(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $response = $this->postJson('/api/transactions', $this->payload([
            'items' => [
                ['product_id' => $product->id, 'qty' => 1, 'unit_price' => 15_000],
            ],
            'payments' => [['method' => 'qris', 'amount' => 15_000]],
        ]));

        $response->assertCreated()
            ->assertJsonPath('data.total', 15_000)
            ->assertJsonPath('data.items.0.unit_price', 15_000)
            ->assertJsonPath('data.payments.0.method', 'qris')
            ->assertJsonPath('data.payments.0.change_amount', 0);
    }

    public function test_it_accepts_a_client_provided_id_and_is_idempotent(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $id = (string) Str::uuid();

        $payload = $this->payload([
            'id' => $id,
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000, 'tendered_amount' => 20_000]],
        ]);

        $this->postJson('/api/transactions', $payload)
            ->assertCreated()
            ->assertJsonPath('data.id', $id);

        $this->postJson('/api/transactions', $payload)
            ->assertOk()
            ->assertJsonPath('data.id', $id);

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('transaction_items', 1);
        $this->assertDatabaseCount('payments', 1);
        $this->assertSame(49, $product->fresh()->stock);
    }

    public function test_it_rejects_payment_total_that_does_not_match(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $this->postJson('/api/transactions', $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 10_000]],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payments']);

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_it_rejects_cash_tendered_below_payment_amount(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $this->postJson('/api/transactions', $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000, 'tendered_amount' => 10_000]],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payments.0.tendered_amount']);
    }

    public function test_it_rejects_products_from_another_store_or_inactive_products(): void
    {
        $otherStoreProduct = Product::factory()->create([
            'store_id' => (string) Str::uuid(),
            'price' => 18_000,
        ]);
        $inactive = $this->createProduct('Kopi Nonaktif', 18_000, active: false);

        $this->postJson('/api/transactions', $this->payload([
            'items' => [['product_id' => $otherStoreProduct->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.product_id']);

        $this->postJson('/api/transactions', $this->payload([
            'items' => [['product_id' => $inactive->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.product_id']);
    }

    public function test_it_rejects_duplicate_transaction_number(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);

        $payload = $this->payload([
            'transaction_number' => 'TRX-MANUAL-001',
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
        ]);

        $this->postJson('/api/transactions', $payload)->assertCreated();

        $this->postJson('/api/transactions', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['transaction_number']);
    }

    public function test_it_validates_checkout_payload(): void
    {
        $this->postJson('/api/transactions', $this->payload([
            'items' => [],
            'payments' => [],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items', 'payments']);

        $product = $this->createProduct('Kopi Susu', 18_000);

        $this->postJson('/api/transactions', $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 0]],
            'payments' => [['method' => 'bitcoin', 'amount' => 18_000]],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.qty', 'payments.0.method']);
    }

    public function test_it_stores_item_and_order_discount_snapshots(): void
    {
        $product = $this->createProduct('Kopi Susu', 20_000);

        $this->postJson('/api/transactions', $this->payload([
            'items' => [[
                'product_id' => $product->id,
                'qty' => 1,
                'discount' => ['type' => 'nominal', 'value' => 5_000],
            ]],
            'order_discount' => ['type' => 'nominal', 'value' => 2_000],
            'payments' => [['method' => 'cash', 'amount' => 13_000]],
        ]))->assertCreated();

        $item = TransactionItem::firstOrFail();
        $transaction = Transaction::firstOrFail();

        $this->assertSame('nominal', $item->discount_type);
        $this->assertSame('5000.00', $item->discount_value);
        $this->assertSame('5000.00', $item->discount_amount);
        $this->assertSame('nominal', $transaction->order_discount_type);
        $this->assertSame('2000.00', $transaction->order_discount_value);
        $this->assertSame('13000.00', $transaction->total);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return [
            'store_id' => $this->storeId,
            ...$overrides,
        ];
    }

    private function createProduct(string $name, int $price, bool $active = true): Product
    {
        return Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => $name,
            'price' => $price,
            'stock' => 50,
            'is_active' => $active,
        ]);
    }
}

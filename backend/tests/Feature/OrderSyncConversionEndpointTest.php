<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class OrderSyncConversionEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create([
            'name' => 'Warung Sinar Jaya',
            'catalog_slug' => 'warung-sinar-jaya',
            'catalog_active' => true,
        ]);
        $this->product = Product::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu Gula Aren',
            'price' => 18_000,
            'stock' => 10,
            'is_active' => true,
        ]);
    }

    public function test_order_is_converted_to_one_transaction_once_via_sync_queue(): void
    {
        $order = $this->placeOrder([
            ['product_id' => $this->product->id, 'qty' => 2],
        ]);

        $this->authenticate($this->store->id, User::ROLE_CASHIER, 'Kasir Sari');

        $payload = $this->syncPayload($order, [
            'method' => 'cash',
            'amount' => 36_000,
            'tendered_amount' => 50_000,
        ]);

        $first = $this->postJson('/api/sync/push', $payload);

        $first->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        $transactionId = $first->json('data.transactions.0.id');
        $transactionNumber = $first->json('data.transactions.0.transaction_number');

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('transaction_items', 1);
        $this->assertDatabaseCount('payments', 1);
        $this->assertDatabaseCount('stock_movements', 1);

        $transaction = Transaction::query()->with(['items', 'payments'])->firstOrFail();

        $this->assertSame($transactionId, $transaction->id);
        $this->assertSame($transactionNumber, $transaction->transaction_number);
        $this->assertSame('completed', $transaction->status);
        $this->assertSame('wa_order', $transaction->source);
        $this->assertSame('Kasir Sari', $transaction->cashier_name);
        $this->assertSame('Bu Sari', $transaction->customer_name);
        $this->assertSame('36000.00', $transaction->total);
        $this->assertSame('50000.00', $transaction->payments->first()->tendered_amount);
        $this->assertSame('14000.00', $transaction->payments->first()->change_amount);

        $this->assertSame(8, $this->product->fresh()->stock);

        $movement = StockMovement::query()->firstOrFail();

        $this->assertSame('sale', $movement->type);
        $this->assertSame('order', $movement->reference_type);
        $this->assertSame($order->id, $movement->reference_id);
        $this->assertEquals(-2, $movement->quantity);

        $order->refresh();

        $this->assertSame('completed', $order->status);
        $this->assertSame($transaction->id, $order->transaction_id);
        $this->assertNotNull($order->processed_at);

        // Kirim ulang antrean yang sama: tidak membuat transaksi atau potongan stok baru.
        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.id', $transactionId)
            ->assertJsonPath('data.transactions.0.status', 'existing');

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('stock_movements', 1);
        $this->assertSame(8, $this->product->fresh()->stock);
    }

    public function test_order_with_decimal_quantity_decrements_stock_once(): void
    {
        $unit = \App\Models\Unit::query()
            ->where('store_id', $this->store->id)
            ->where('abbreviation', 'kg')
            ->firstOrFail();
        $rice = Product::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Beras Pandan Wangi',
            'price' => 15_000,
            'stock' => 5,
            'unit_id' => $unit->id,
            'is_active' => true,
        ]);

        $order = $this->placeOrder([
            ['product_id' => $rice->id, 'qty' => 1.5],
        ]);

        $this->authenticate($this->store->id, User::ROLE_CASHIER);

        $this->postJson('/api/sync/push', $this->syncPayload($order, [
            'method' => 'qris',
            'amount' => 22_500,
        ]))->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        $this->assertEquals(3.5, (float) $rice->fresh()->stock);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_sync_rejects_an_order_from_another_store(): void
    {
        $otherStore = Store::factory()->create([
            'catalog_slug' => 'toko-lain',
            'catalog_active' => true,
        ]);
        $otherOrder = Order::query()->create([
            'store_id' => $otherStore->id,
            'order_number' => 'ORD-OTHER-1',
            'status' => 'new',
            'source' => 'catalog',
            'buyer_name' => 'Orang Lain',
            'buyer_phone' => '081200000000',
            'subtotal' => 18_000,
            'total' => 18_000,
            'item_count' => 1,
            'placed_at' => now(),
        ]);
        $otherOrder->items()->create([
            'product_id' => $this->product->id,
            'name' => 'Kopi Susu Gula Aren',
            'sku' => 'KOP-001',
            'unit' => 'pcs',
            'price' => 18_000,
            'quantity' => 1,
            'subtotal' => 18_000,
        ]);

        $this->authenticate($this->store->id, User::ROLE_CASHIER);

        $payload = $this->syncPayload($otherOrder, [
            'method' => 'cash',
            'amount' => 18_000,
        ]);
        $payload['store_id'] = $this->store->id;

        $response = $this->postJson('/api/sync/push', $payload);

        $response->assertStatus(422);
        $this->assertSame(
            'Pesanan tidak ditemukan pada toko ini.',
            $response->json('errors')['transactions.0.order_id'][0] ?? null,
        );

        $this->assertDatabaseCount('transactions', 0);
        $this->assertSame(10, $this->product->fresh()->stock);
    }

    public function test_sync_rejects_a_cancelled_order(): void
    {
        $order = $this->placeOrder([
            ['product_id' => $this->product->id, 'qty' => 1],
        ]);
        $order->forceFill(['status' => 'cancelled'])->save();

        $this->authenticate($this->store->id, User::ROLE_CASHIER);

        $response = $this->postJson('/api/sync/push', $this->syncPayload($order, [
            'method' => 'cash',
            'amount' => 18_000,
        ]));

        $response->assertStatus(422);
        $this->assertSame(
            'Pesanan yang dibatalkan tidak dapat diproses.',
            $response->json('errors')['transactions.0.status'][0] ?? null,
        );

        $this->assertDatabaseCount('transactions', 0);
        $this->assertSame('cancelled', $order->fresh()->status);
        $this->assertSame(10, $this->product->fresh()->stock);
    }

    public function test_warehouse_role_cannot_access_wa_order_endpoints(): void
    {
        $order = $this->placeOrder([
            ['product_id' => $this->product->id, 'qty' => 1],
        ]);

        $this->authenticate($this->store->id, User::ROLE_WAREHOUSE);

        $this->getJson('/api/orders?store_id='.$this->store->id)->assertForbidden();
        $this->getJson('/api/orders/'.$order->id.'?store_id='.$this->store->id)->assertForbidden();
        $this->patchJson('/api/orders/'.$order->id.'/status', [
            'store_id' => $this->store->id,
            'status' => 'processing',
        ])->assertForbidden();
        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => false,
        ])->assertForbidden();
        $this->postJson('/api/sync/push', $this->syncPayload($order, [
            'method' => 'cash',
            'amount' => 18_000,
        ]))->assertForbidden();

        $this->assertDatabaseCount('transactions', 0);
        $this->assertSame('new', $order->fresh()->status);
    }

    private function placeOrder(array $items): Order
    {
        $response = $this->postJson('/api/catalog/warung-sinar-jaya/orders', [
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'notes' => 'Ambil sore',
            'items' => $items,
        ])->assertCreated();

        return Order::query()->with('items')->findOrFail($response->json('data.id'));
    }

    private function syncPayload(Order $order, array $payment): array
    {
        $order->loadMissing('items');

        return [
            'store_id' => $order->store_id,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'order_id' => $order->id,
                'customer_name' => $order->buyer_name,
                'items' => $order->items->map(fn ($item) => [
                    'product_id' => $item->product_id,
                    'qty' => (float) $item->quantity,
                    'unit_price' => (float) $item->price,
                    'unit_name' => $item->unit,
                ])->all(),
                'payments' => [$payment],
            ]],
        ];
    }
}

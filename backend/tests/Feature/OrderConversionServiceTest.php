<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Store;
use App\Models\Transaction;
use App\Services\Catalog\OrderConversionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class OrderConversionServiceTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private OrderConversionService $service;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $this->service = app(OrderConversionService::class);
    }

    public function test_it_converts_an_order_using_product_snapshots(): void
    {
        $product = $this->product(['stock' => 10, 'price' => 18_000]);
        $order = $this->orderWithItem($product, [
            'name' => 'Kopi Susu Spesial',
            'price' => 18_000,
            'quantity' => 2,
            'subtotal' => 36_000,
        ]);

        $product->update(['name' => 'Nama Produk Baru', 'price' => 25_000]);

        $transaction = $this->service->convert($order, [
            'payment_method' => 'cash',
            'tendered_amount' => 50_000,
            'cashier_name' => 'Budi',
        ]);

        $this->assertSame('completed', $transaction->status);
        $this->assertSame('wa_order', $transaction->source);
        $this->assertSame('Bu Sari', $transaction->customer_name);
        $this->assertSame('Budi', $transaction->cashier_name);
        $this->assertSame('36000.00', $transaction->total);
        $this->assertSame('36000.00', $transaction->paid_total);
        $this->assertSame('14000.00', $transaction->change_total);

        $item = $transaction->items->firstOrFail();

        $this->assertSame('Kopi Susu Spesial', $item->product_name);
        $this->assertSame('18000.00', $item->unit_price);
        $this->assertSame(2, $item->qty);
        $this->assertSame('36000.00', $item->subtotal);

        $payment = $transaction->payments->firstOrFail();

        $this->assertSame('cash', $payment->method);
        $this->assertSame('36000.00', $payment->amount);
        $this->assertSame('50000.00', $payment->tendered_amount);
        $this->assertSame('14000.00', $payment->change_amount);

        $this->assertSame(8, $product->fresh()->stock);

        $movement = StockMovement::query()->firstOrFail();

        $this->assertSame('sale', $movement->type);
        $this->assertSame(-2, $movement->quantity);
        $this->assertSame('order', $movement->reference_type);
        $this->assertSame($order->id, $movement->reference_id);

        $order->refresh();

        $this->assertSame('completed', $order->status);
        $this->assertSame($transaction->id, $order->transaction_id);
        $this->assertNotNull($order->processed_at);
    }

    public function test_conversion_is_idempotent(): void
    {
        $product = $this->product(['stock' => 5]);
        $order = $this->orderWithItem($product, [
            'quantity' => 1,
            'subtotal' => 18_000,
        ]);

        $first = $this->service->convert($order);
        $second = $this->service->convert($order->fresh());

        $this->assertSame($first->id, $second->id);
        $this->assertSame(4, $product->fresh()->stock);
        $this->assertSame(1, Transaction::count());
        $this->assertSame(1, StockMovement::count());
    }

    public function test_it_accepts_a_non_cash_payment(): void
    {
        $product = $this->product(['stock' => 5]);
        $order = $this->orderWithItem($product, ['quantity' => 1, 'subtotal' => 18_000]);

        $transaction = $this->service->convert($order, [
            'payment_method' => 'qris',
            'reference_number' => 'QR-123',
        ]);

        $payment = $transaction->payments->firstOrFail();

        $this->assertSame('qris', $payment->method);
        $this->assertSame('QR-123', $payment->reference_number);
        $this->assertNull($payment->tendered_amount);
        $this->assertSame('0.00', $payment->change_amount);
    }

    public function test_it_rejects_a_cancelled_order(): void
    {
        $product = $this->product();
        $order = $this->orderWithItem($product, [], ['status' => 'cancelled']);

        $this->expectException(ValidationException::class);

        $this->service->convert($order);

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_it_rejects_conversion_when_stock_is_insufficient(): void
    {
        $product = $this->product(['stock' => 1]);
        $order = $this->orderWithItem($product, [
            'quantity' => 2,
            'subtotal' => 36_000,
        ]);

        try {
            $this->service->convert($order);
            $this->fail('Konversi seharusnya ditolak.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('items', $exception->errors());
        }

        $this->assertDatabaseCount('transactions', 0);
        $this->assertSame('new', $order->fresh()->status);
        $this->assertNull($order->fresh()->transaction_id);
        $this->assertSame(1, $product->fresh()->stock);
    }

    public function test_it_rejects_an_inconsistent_order_total(): void
    {
        $product = $this->product();
        $order = $this->orderWithItem($product, [
            'quantity' => 1,
            'subtotal' => 18_000,
        ]);
        $order->forceFill(['total' => 99_000, 'subtotal' => 99_000])->save();

        $this->expectException(ValidationException::class);

        $this->service->convert($order);
    }

    private function product(array $overrides = []): Product
    {
        return Product::factory()->create(array_merge([
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu Gula Aren',
            'price' => 18_000,
            'stock' => 10,
            'is_active' => true,
        ], $overrides));
    }

    private function orderWithItem(
        Product $product,
        array $itemOverrides = [],
        array $orderOverrides = [],
    ): Order {
        $quantity = (int) ($itemOverrides['quantity'] ?? 1);
        $price = (float) ($itemOverrides['price'] ?? $product->price);
        $subtotal = (float) ($itemOverrides['subtotal'] ?? ($quantity * $price));

        $order = Order::query()->create(array_merge([
            'store_id' => $this->store->id,
            'order_number' => 'ORD-'.strtoupper(Str::random(8)),
            'status' => 'new',
            'source' => 'catalog',
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'notes' => 'Ambil sore',
            'subtotal' => $subtotal,
            'total' => $subtotal,
            'item_count' => $quantity,
            'placed_at' => now(),
        ], $orderOverrides));

        $order->items()->create(array_merge([
            'product_id' => $product->id,
            'name' => 'Kopi Susu Gula Aren',
            'sku' => 'KOP-001',
            'unit' => 'pcs',
            'price' => $price,
            'quantity' => $quantity,
            'subtotal' => $subtotal,
        ], $itemOverrides));

        return $order;
    }
}

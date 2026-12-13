<?php

namespace Tests\Feature;

use App\Models\CatalogProduct;
use App\Models\Order;
use App\Models\Product;
use App\Models\Store;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PublicOrderEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Unit $unit;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create([
            'name' => 'Warung Sinar Jaya',
            'catalog_slug' => 'warung-sinar-jaya',
        ]);
        $this->unit = Unit::query()->where('abbreviation', 'pcs')->firstOrFail();
    }

    public function test_it_creates_an_order_with_server_prices_and_snapshots(): void
    {
        $coffee = $this->product([
            'name' => 'Kopi Susu Gula Aren',
            'price' => 18_000,
            'stock' => 10,
        ]);
        $bread = $this->product([
            'name' => 'Roti Bakar Cokelat',
            'price' => 15_000,
            'stock' => 8,
        ]);

        $response = $this->postJson($this->url(), [
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'notes' => 'Ambil sore',
            'items' => [
                ['product_id' => $coffee->id, 'qty' => 2],
                ['product_id' => $bread->id, 'qty' => 1],
            ],
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.store_id', $this->store->id)
            ->assertJsonPath('data.status', 'new')
            ->assertJsonPath('data.source', 'catalog')
            ->assertJsonPath('data.buyer_name', 'Bu Sari')
            ->assertJsonPath('data.buyer_phone', '0812-3456-7890')
            ->assertJsonPath('data.notes', 'Ambil sore')
            ->assertJsonPath('data.subtotal', 51_000)
            ->assertJsonPath('data.total', 51_000)
            ->assertJsonPath('data.item_count', 3)
            ->assertJsonCount(2, 'data.items');

        $items = collect($response->json('data.items'))->keyBy('product_id');

        $this->assertSame('Kopi Susu Gula Aren', $items[$coffee->id]['name']);
        $this->assertSame(18_000, $items[$coffee->id]['price']);
        $this->assertSame(2, $items[$coffee->id]['qty']);
        $this->assertSame(36_000, $items[$coffee->id]['subtotal']);
        $this->assertSame('pcs', $items[$coffee->id]['unit']);
        $this->assertSame(15_000, $items[$bread->id]['subtotal']);

        $order = Order::query()->firstOrFail();

        $this->assertMatchesRegularExpression(
            '/^ORD-\d{8}-[A-Z0-9]{6}$/',
            $order->order_number,
        );
        $this->assertSame($order->id, $response->json('data.id'));
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('order_items', 2);
    }

    public function test_it_accepts_whatsapp_as_order_source(): void
    {
        $product = $this->product();

        $this->postJson($this->url(), [
            'buyer_name' => 'Pak Budi',
            'buyer_phone' => '0813-3333-4444',
            'source' => 'whatsapp',
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ])
            ->assertCreated()
            ->assertJsonPath('data.source', 'whatsapp');
    }

    public function test_it_rejects_products_that_are_not_available_in_the_catalog(): void
    {
        $inactive = $this->product(['is_active' => false]);
        $empty = $this->product(['stock' => 0]);
        $otherStore = $this->product(['store_id' => (string) Str::uuid()]);
        $hidden = $this->product();
        CatalogProduct::create([
            'store_id' => $this->store->id,
            'product_id' => $hidden->id,
            'is_visible' => false,
        ]);

        foreach ([$inactive, $empty, $otherStore, $hidden] as $product) {
            $this->postJson($this->url(), $this->payload([
                'items' => [['product_id' => $product->id, 'qty' => 1]],
            ]))->assertStatus(422);
        }

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_it_rejects_quantity_above_available_stock(): void
    {
        $product = $this->product(['stock' => 2]);

        $this->postJson($this->url(), $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 3]],
        ]))
            ->assertStatus(422)
            ->assertJsonPath('errors.items.0', 'Stok Kopi Susu Gula Aren tidak mencukupi.');

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_it_validates_buyer_and_order_items(): void
    {
        $product = $this->product();

        $this->postJson($this->url(), [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['buyer_name', 'buyer_phone', 'items']);

        $this->postJson($this->url(), $this->payload(['items' => []]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['items']);

        $this->postJson($this->url(), $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 0]],
        ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['items.0.qty']);

        $this->postJson($this->url(), $this->payload([
            'items' => [
                ['product_id' => $product->id, 'qty' => 1],
                ['product_id' => $product->id, 'qty' => 1],
            ],
        ]))
            ->assertStatus(422);

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_it_is_idempotent_with_a_client_provided_id(): void
    {
        $product = $this->product();
        $id = (string) Str::uuid();
        $payload = $this->payload([
            'id' => $id,
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ]);

        $first = $this->postJson($this->url(), $payload);
        $first->assertCreated()->assertJsonPath('data.id', $id);

        $second = $this->postJson($this->url(), $payload);
        $second->assertOk()
            ->assertJsonPath('data.id', $id)
            ->assertJsonPath('data.order_number', $first->json('data.order_number'));

        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('order_items', 1);
    }

    public function test_it_rejects_a_client_id_used_by_another_store(): void
    {
        $product = $this->product();
        $order = Order::query()->create([
            'store_id' => (string) Str::uuid(),
            'order_number' => 'ORD-OTHER-1',
            'buyer_name' => 'Orang Lain',
            'buyer_phone' => '081200000000',
            'placed_at' => now(),
        ]);

        $this->postJson($this->url(), $this->payload([
            'id' => $order->id,
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ]))
            ->assertStatus(422)
            ->assertJsonPath('errors.id.0', 'ID pesanan sudah digunakan.');
    }

    public function test_it_returns_not_found_for_unknown_catalog_slug(): void
    {
        $product = $this->product();

        $this->postJson('/api/catalog/toko-tidak-ada/orders', $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ]))
            ->assertNotFound()
            ->assertJsonPath('message', 'Katalog tidak ditemukan.');
    }

    private function product(array $overrides = []): Product
    {
        return Product::factory()->create(array_merge([
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu Gula Aren',
            'price' => 18_000,
            'stock' => 10,
            'unit_id' => $this->unit->id,
            'is_active' => true,
        ], $overrides));
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'notes' => null,
            'items' => [],
        ], $overrides);
    }

    private function url(): string
    {
        return '/api/catalog/warung-sinar-jaya/orders';
    }
}

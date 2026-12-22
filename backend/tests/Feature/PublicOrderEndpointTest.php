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

        $this->assertArrayNotHasKey('stock', $response->json('data'));
        $this->assertArrayNotHasKey('stock', $response->json('data.items.0'));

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

        $response = $this->postJson($this->url(), $this->payload([
            'items' => [['product_id' => $product->id, 'qty' => 3]],
        ]));

        $response->assertStatus(422)
            ->assertJsonValidationErrors([
                'items.0.qty' => 'Stok Kopi Susu Gula Aren tidak mencukupi untuk jumlah ini. Kurangi jumlahnya atau hubungi toko.',
            ]);

        $this->assertStringNotContainsString(
            '2',
            $response->json('errors')['items.0.qty'][0],
        );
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

    public function test_it_ignores_client_prices_and_uses_server_prices(): void
    {
        $product = $this->product(['price' => 18_000, 'stock' => 10]);

        $this->postJson($this->url(), $this->payload([
            'subtotal' => 1,
            'total' => 1,
            'items' => [[
                'product_id' => $product->id,
                'qty' => 2,
                'price' => 1,
                'unit_price' => 1,
                'subtotal' => 1,
            ]],
        ]))
            ->assertCreated()
            ->assertJsonPath('data.subtotal', 36_000)
            ->assertJsonPath('data.total', 36_000)
            ->assertJsonPath('data.items.0.price', 18_000)
            ->assertJsonPath('data.items.0.subtotal', 36_000);

        $order = Order::query()->firstOrFail();

        $this->assertSame('36000.00', $order->total);
    }

    public function test_it_validates_indonesian_whatsapp_numbers(): void
    {
        $product = $this->product();

        foreach (['12345', '0812', 'abc', '0812-3456-7890123456789'] as $invalid) {
            $this->postJson($this->url(), $this->payload([
                'buyer_phone' => $invalid,
                'items' => [['product_id' => $product->id, 'qty' => 1]],
            ]))
                ->assertStatus(422)
                ->assertJsonPath(
                    'errors.buyer_phone.0',
                    'Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.',
                );
        }

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_it_accepts_whatsapp_number_variants(): void
    {
        $product = $this->product();

        foreach (['081234567890', '+62 812-3456-7890', '6281234567890'] as $phone) {
            $this->postJson($this->url(), $this->payload([
                'buyer_phone' => $phone,
                'items' => [['product_id' => $product->id, 'qty' => 1]],
            ]))->assertCreated();
        }

        $this->assertDatabaseCount('orders', 3);
    }

    public function test_it_rejects_a_product_from_another_store(): void
    {
        $otherStore = Store::factory()->create(['catalog_slug' => 'toko-lain']);
        $otherProduct = Product::factory()->create([
            'store_id' => $otherStore->id,
            'name' => 'Produk Toko Lain',
            'stock' => 10,
            'is_active' => true,
        ]);

        $this->postJson($this->url(), $this->payload([
            'items' => [['product_id' => $otherProduct->id, 'qty' => 1]],
        ]))
            ->assertStatus(422)
            ->assertJsonPath('errors.items.0', 'Beberapa produk tidak tersedia di katalog.');

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_retry_returns_existing_order_even_when_stock_is_gone(): void
    {
        $product = $this->product(['stock' => 1]);
        $id = (string) Str::uuid();
        $payload = $this->payload([
            'id' => $id,
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ]);

        $first = $this->postJson($this->url(), $payload)->assertCreated();
        $product->forceFill(['stock' => 0])->save();

        $this->postJson($this->url(), $payload)
            ->assertOk()
            ->assertJsonPath('data.id', $id)
            ->assertJsonPath('data.order_number', $first->json('data.order_number'));

        $this->assertDatabaseCount('orders', 1);
    }

    public function test_it_rate_limits_public_order_submissions(): void
    {
        $product = $this->product();

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson($this->url(), $this->payload([
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $product->id, 'qty' => 1]],
            ]))->assertCreated();
        }

        $this->postJson($this->url(), $this->payload([
            'id' => (string) Str::uuid(),
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ]))
            ->assertStatus(429)
            ->assertJsonPath(
                'message',
                'Terlalu banyak pesanan dikirim. Coba lagi beberapa saat lagi.',
            );

        $this->assertDatabaseCount('orders', 5);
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

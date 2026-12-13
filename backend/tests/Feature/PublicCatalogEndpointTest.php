<?php

namespace Tests\Feature;

use App\Models\CatalogProduct;
use App\Models\Product;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PublicCatalogEndpointTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_returns_store_identity_and_sellable_products(): void
    {
        $store = Store::factory()->create([
            'name' => 'Warung Sinar Jaya',
            'address' => 'Jl. Merdeka No. 21, Bandung',
            'phone' => '0812-3456-7890',
            'catalog_slug' => 'warung-sinar-jaya',
            'catalog_whatsapp_number' => null,
        ]);

        $product = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Kopi Susu Gula Aren',
            'price' => 18_000,
            'stock' => 12,
            'is_active' => true,
        ]);

        Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Produk Nonaktif',
            'is_active' => false,
        ]);

        Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Produk Habis',
            'stock' => 0,
            'is_active' => true,
        ]);

        Product::factory()->create([
            'store_id' => (string) Str::uuid(),
            'name' => 'Produk Toko Lain',
        ]);

        $response = $this->getJson('/api/catalog/warung-sinar-jaya');

        $response->assertOk()
            ->assertJsonPath('data.store.id', $store->id)
            ->assertJsonPath('data.store.name', 'Warung Sinar Jaya')
            ->assertJsonPath('data.store.address', 'Jl. Merdeka No. 21, Bandung')
            ->assertJsonPath('data.store.catalog_slug', 'warung-sinar-jaya')
            ->assertJsonPath('data.store.whatsapp_number', '0812-3456-7890')
            ->assertJsonCount(1, 'data.products')
            ->assertJsonPath('data.products.0.id', $product->id)
            ->assertJsonPath('data.products.0.name', 'Kopi Susu Gula Aren')
            ->assertJsonPath('data.products.0.price', 18000)
            ->assertJsonPath('data.products.0.stock', 12)
            ->assertJsonPath('meta.count', 1);

        $this->assertArrayNotHasKey('cost_price', $response->json('data.products.0'));
        $this->assertArrayNotHasKey('supplier_id', $response->json('data.products.0'));
    }

    public function test_catalog_whatsapp_number_overrides_store_phone(): void
    {
        Store::factory()->create([
            'phone' => '0812-3456-7890',
            'catalog_slug' => 'toko-utama',
            'catalog_whatsapp_number' => '0812-7777-8888',
        ]);

        $this->getJson('/api/catalog/toko-utama')
            ->assertOk()
            ->assertJsonPath('data.store.whatsapp_number', '0812-7777-8888');
    }

    public function test_it_excludes_products_hidden_from_the_catalog(): void
    {
        $store = Store::factory()->create(['catalog_slug' => 'toko-utama']);

        $visible = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Produk Tampil',
            'stock' => 10,
        ]);
        $hidden = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Produk Disembunyikan',
            'stock' => 10,
        ]);
        $defaultVisible = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Produk Tanpa Pengaturan',
            'stock' => 10,
        ]);

        CatalogProduct::create([
            'store_id' => $store->id,
            'product_id' => $visible->id,
            'is_visible' => true,
        ]);
        CatalogProduct::create([
            'store_id' => $store->id,
            'product_id' => $hidden->id,
            'is_visible' => false,
        ]);

        $response = $this->getJson('/api/catalog/toko-utama');

        $response->assertOk()
            ->assertJsonCount(2, 'data.products');

        $names = collect($response->json('data.products'))->pluck('name')->all();

        $this->assertContains('Produk Tampil', $names);
        $this->assertContains('Produk Tanpa Pengaturan', $names);
        $this->assertNotContains('Produk Disembunyikan', $names);
        $this->assertTrue($defaultVisible->is_active);
    }

    public function test_it_sorts_featured_and_ordered_products_first(): void
    {
        $store = Store::factory()->create(['catalog_slug' => 'toko-utama']);

        $featured = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Beta Featured',
            'stock' => 10,
        ]);
        $firstSort = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Delta Urutan Satu',
            'stock' => 10,
        ]);
        $secondSort = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Gamma Urutan Dua',
            'stock' => 10,
        ]);
        Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Alpha Tanpa Pengaturan',
            'stock' => 10,
        ]);

        CatalogProduct::create([
            'store_id' => $store->id,
            'product_id' => $featured->id,
            'is_featured' => true,
            'sort_order' => 10,
        ]);
        CatalogProduct::create([
            'store_id' => $store->id,
            'product_id' => $firstSort->id,
            'sort_order' => 1,
        ]);
        CatalogProduct::create([
            'store_id' => $store->id,
            'product_id' => $secondSort->id,
            'sort_order' => 2,
        ]);

        $response = $this->getJson('/api/catalog/toko-utama');

        $response->assertOk()
            ->assertJsonPath('data.products.0.name', 'Beta Featured')
            ->assertJsonPath('data.products.0.is_featured', true)
            ->assertJsonPath('data.products.1.name', 'Delta Urutan Satu')
            ->assertJsonPath('data.products.2.name', 'Gamma Urutan Dua')
            ->assertJsonPath('data.products.3.name', 'Alpha Tanpa Pengaturan');
    }

    public function test_it_returns_catalog_description_and_unit(): void
    {
        $store = Store::factory()->create(['catalog_slug' => 'toko-utama']);
        $product = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Kopi Susu',
            'stock' => 10,
        ]);

        CatalogProduct::create([
            'store_id' => $store->id,
            'product_id' => $product->id,
            'description' => 'Kopi susu segar dengan gula aren.',
            'sort_order' => 1,
        ]);

        $this->getJson('/api/catalog/toko-utama')
            ->assertOk()
            ->assertJsonPath(
                'data.products.0.description',
                'Kopi susu segar dengan gula aren.',
            )
            ->assertJsonPath('data.products.0.sort_order', 1);
    }

    public function test_it_returns_not_found_for_unknown_slug(): void
    {
        $this->getJson('/api/catalog/toko-tidak-ada')
            ->assertNotFound()
            ->assertJsonPath('message', 'Katalog tidak ditemukan.');
    }
}

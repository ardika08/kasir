<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Store;
use App\Models\Supplier;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProductCrudEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Unit $unit;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $this->unit = Unit::where('abbreviation', 'pcs')->firstOrFail();
        $this->supplier = Supplier::factory()->create(['store_id' => $this->store->id]);
        $this->authenticate($this->store->id);
    }

    public function test_it_creates_a_product_and_generates_sku(): void
    {
        // category_id kini harus kategori milik toko (dulu boleh UUID acak tanpa tabel).
        $category = Category::create(['store_id' => $this->store->id, 'name' => 'Minuman', 'sort_order' => 1]);

        $response = $this->postJson('/api/products', [
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu Gula Aren',
            'price' => 18_000,
            'cost_price' => 12_000,
            'stock' => 10,
            'min_stock' => 5,
            'unit_id' => $this->unit->id,
            'supplier_id' => $this->supplier->id,
            'category_id' => $category->id,
            'barcode' => '8991002100011',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'Kopi Susu Gula Aren')
            ->assertJsonPath('data.unit_name', 'Pieces')
            ->assertJsonPath('data.unit_abbreviation', 'pcs')
            ->assertJsonPath('data.supplier_name', $this->supplier->name)
            ->assertJsonPath('data.price', 18_000)
            ->assertJsonPath('data.stock', 10)
            ->assertJsonPath('data.min_stock', 5)
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('data.category_id', $category->id)
            ->assertJsonPath('data.category_name', 'Minuman')
            ->assertJsonPath('data.barcode', '8991002100011');

        $this->assertMatchesRegularExpression('/^SKU-[A-Z0-9]{6,10}$/', $response->json('data.sku'));

        $this->assertDatabaseHas('products', [
            'id' => $response->json('data.id'),
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu Gula Aren',
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $response->json('data.id'),
            'type' => 'initial',
            'quantity' => 10,
            'stock_before' => 0,
            'stock_after' => 10,
        ]);
    }

    public function test_it_uploads_a_product_photo_to_r2_disk(): void
    {
        Storage::fake('r2');
        config(['filesystems.product_photo_disk' => 'r2']);

        $response = $this->post('/api/products', [
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu Foto',
            'price' => 18_000,
            'unit_id' => $this->unit->id,
            'photo' => UploadedFile::fake()->image('kopi.jpg')->size(300),
        ], ['Accept' => 'application/json']);

        $response->assertCreated();

        $productId = $response->json('data.id');
        $url = (string) $response->json('data.image_url');
        $path = (string) parse_url($url, PHP_URL_PATH);

        $this->assertNotNull($response->json('data.image_url'));
        $this->assertMatchesRegularExpression(
            '#^/storage/stores/'.preg_quote($this->store->id, '#').'/products/[a-z0-9]{32}\.jpg$#',
            $path,
        );
        $this->assertStringNotContainsString($productId, $url);
        Storage::disk('r2')->assertExists((string) Str::after($path, '/storage/'));
    }

    public function test_it_validates_product_payload_and_scope(): void
    {
        // store_id opsional: tanpa store_id produk masuk ke toko akun.
        $this->postJson('/api/products', [
            'name' => 'Tanpa Toko',
            'price' => 10_000,
        ])
            ->assertCreated()
            ->assertJsonPath('data.store_id', $this->store->id);

        $this->postJson('/api/products', [
            'store_id' => $this->store->id,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'price']);

        $otherSupplier = Supplier::factory()->create(['store_id' => (string) Str::uuid()]);

        $this->postJson('/api/products', [
            'store_id' => $this->store->id,
            'name' => 'Produk',
            'price' => 10_000,
            'unit_id' => (string) Str::uuid(),
            'supplier_id' => $otherSupplier->id,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['unit_id', 'supplier_id']);

        $first = $this->createProduct(['sku' => 'SKU-DUP', 'barcode' => '111111']);

        $this->postJson('/api/products', [
            'store_id' => $this->store->id,
            'name' => 'Duplikat',
            'price' => 10_000,
            'sku' => 'SKU-DUP',
            'barcode' => '111111',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['sku', 'barcode']);

        $this->assertSame($this->store->id, $first->store_id);
    }

    public function test_it_lists_searches_and_filters_products(): void
    {
        $active = $this->createProduct(['name' => 'Kopi Susu', 'price' => 18_000]);
        $inactive = $this->createProduct([
            'name' => 'Kopi Nonaktif',
            'is_active' => false,
        ]);
        $other = Product::factory()->create([
            'store_id' => (string) Str::uuid(),
            'name' => 'Kopi Toko Lain',
        ]);

        $response = $this->getJson($this->url(['per_page' => 10]));

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.name', 'Kopi Nonaktif')
            ->assertJsonPath('data.0.unit_name', 'Pieces');

        $this->getJson($this->url(['q' => 'sus']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $active->id);

        $this->getJson($this->url(['is_active' => 0]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $inactive->id);

        $this->assertNotSame($active->id, $inactive->id);
        $this->assertNotSame($active->id, $other->id);
    }

    public function test_it_shows_a_product_and_enforces_store_scope(): void
    {
        $product = $this->createProduct(['name' => 'Kopi Susu']);

        $this->getJson($this->productUrl($product))
            ->assertOk()
            ->assertJsonPath('data.id', $product->id)
            ->assertJsonPath('data.supplier_name', $this->supplier->name);

        $this->getJson(
            "/api/products/{$product->id}?".http_build_query([
                'store_id' => (string) Str::uuid(),
            ]),
        )->assertNotFound();

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson("/api/products/{$product->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $product->id);
    }

    public function test_it_updates_a_product_and_its_photo(): void
    {
        Storage::fake('r2');
        config(['filesystems.product_photo_disk' => 'r2']);
        $product = $this->createProduct(['name' => 'Kopi Susu', 'price' => 18_000]);

        $response = $this->putJson($this->productUrl($product), [
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu Baru',
            'price' => 20_000,
            'stock' => 7,
            'is_active' => false,
            'supplier_id' => $this->supplier->id,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.name', 'Kopi Susu Baru')
            ->assertJsonPath('data.price', 20_000)
            ->assertJsonPath('data.stock', 7)
            ->assertJsonPath('data.is_active', false);

        $photoResponse = $this->post('/api/products/'.$product->id, [
            'store_id' => $this->store->id,
            'photo' => UploadedFile::fake()->image('baru.png'),
        ], ['Accept' => 'application/json']);

        $photoResponse->assertOk();
        $url = (string) $photoResponse->json('data.image_url');
        $path = (string) parse_url($url, PHP_URL_PATH);
        $this->assertMatchesRegularExpression(
            '#^/storage/stores/'.preg_quote($this->store->id, '#').'/products/[a-z0-9]{32}\.png$#',
            $path,
        );
        $this->assertStringNotContainsString($product->id, $url);
        Storage::disk('r2')->assertExists((string) Str::after($path, '/storage/'));
        $this->assertNotNull($product->fresh()->image_url);
        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $product->id,
            'type' => 'adjustment',
            'quantity' => 2,
            'stock_before' => 5,
            'stock_after' => 7,
        ]);
    }

    public function test_it_rejects_duplicate_sku_on_update_while_ignoring_itself(): void
    {
        $first = $this->createProduct(['sku' => 'SKU-SATU']);
        $second = $this->createProduct(['sku' => 'SKU-DUA']);

        $this->putJson($this->productUrl($first), [
            'store_id' => $this->store->id,
            'sku' => 'SKU-SATU',
        ])
            ->assertOk()
            ->assertJsonPath('data.sku', 'SKU-SATU');

        $this->putJson($this->productUrl($second), [
            'store_id' => $this->store->id,
            'sku' => 'SKU-SATU',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['sku']);
    }

    public function test_it_soft_deletes_a_product(): void
    {
        $product = $this->createProduct(['name' => 'Produk Hapus']);

        $this->deleteJson($this->productUrl($product))->assertNoContent();

        $this->assertSoftDeleted('products', ['id' => $product->id]);
        $this->getJson($this->productUrl($product))->assertNotFound();
        $this->getJson($this->url())->assertOk()->assertJsonCount(0, 'data');
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function createProduct(array $overrides = []): Product
    {
        return Product::factory()->create([
            'store_id' => $this->store->id,
            'unit_id' => $this->unit->id,
            'supplier_id' => $this->supplier->id,
            'name' => 'Produk',
            'price' => 10_000,
            'stock' => 5,
            'min_stock' => 2,
            ...$overrides,
        ]);
    }

    /**
     * @param  array<string, mixed>  $params
     */
    private function url(array $params = []): string
    {
        return '/api/products?'.http_build_query([
            'store_id' => $this->store->id,
            ...$params,
        ]);
    }

    private function productUrl(Product $product): string
    {
        return "/api/products/{$product->id}?".http_build_query([
            'store_id' => $this->store->id,
        ]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProductSearchEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = Store::factory()->create()->id;
        $this->authenticate($this->storeId);
    }

    public function test_it_searches_active_products_by_name(): void
    {
        $this->createProduct('Kopi Susu Gula Aren', '8991002100011', 'KOP-001');
        $this->createProduct('Kopi Hitam', '8991002100028', 'KOP-002');
        $this->createProduct('Es Teh Manis', '8991002100035', 'MIN-003');

        $response = $this->getJson($this->url(['q' => 'kopi']));

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.name', 'Kopi Hitam')
            ->assertJsonPath('data.1.name', 'Kopi Susu Gula Aren')
            ->assertJsonPath('meta.count', 2)
            ->assertJsonPath('meta.q', 'kopi');
    }

    public function test_it_searches_by_exact_barcode(): void
    {
        $this->createProduct('Kopi Susu Gula Aren', '8991002100011', 'KOP-001');
        $this->createProduct('Kopi Hitam', '8991002100028', 'KOP-002');

        $response = $this->getJson($this->url(['barcode' => '8991002100028']));

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Kopi Hitam')
            ->assertJsonPath('data.0.barcode', '8991002100028')
            ->assertJsonPath('meta.count', 1);
    }

    public function test_it_only_returns_products_from_the_requested_store(): void
    {
        $this->createProduct('Kopi Susu', '1111111111111', 'KOP-001');

        Product::factory()->create([
            'store_id' => (string) Str::uuid(),
            'name' => 'Kopi Susu Toko Lain',
            'barcode' => '2222222222222',
            'sku' => 'KOP-999',
        ]);

        $response = $this->getJson($this->url(['q' => 'kopi']));

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Kopi Susu');
    }

    public function test_it_excludes_inactive_products(): void
    {
        $this->createProduct('Kopi Susu', '1111111111111', 'KOP-001');
        $this->createProduct('Kopi Dingin', '2222222222222', 'KOP-002', false);

        $response = $this->getJson($this->url(['q' => 'kopi']));

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Kopi Susu');
    }

    public function test_it_searches_by_sku_and_is_case_insensitive(): void
    {
        $this->createProduct('Kopi Susu', '1111111111111', 'KOP-001');

        $this->getJson($this->url(['q' => 'kop-001']))
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson($this->url(['q' => 'KOPI SUSU']))
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_it_returns_all_active_products_without_keyword(): void
    {
        $this->createProduct('Kopi Susu', '1111111111111', 'KOP-001');
        $this->createProduct('Es Teh', '2222222222222', 'MIN-002');
        $this->createProduct('Nonaktif', '3333333333333', 'OLD-003', false);

        $response = $this->getJson($this->url());

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.count', 2)
            ->assertJsonPath('data.0.price', 18_000);
    }

    public function test_it_limits_the_number_of_results(): void
    {
        $this->createProduct('Produk A', '1111111111111', 'SKU-001');
        $this->createProduct('Produk B', '2222222222222', 'SKU-002');
        $this->createProduct('Produk C', '3333333333333', 'SKU-003');

        $this->getJson($this->url(['limit' => 1]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.limit', 1);
    }

    public function test_it_validates_the_search_parameters(): void
    {
        $this->getJson('/api/products/search')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);

        $this->getJson('/api/products/search?store_id=bukan-uuid')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);

        $this->getJson($this->url(['limit' => 51]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['limit']);

        $this->getJson($this->url(['q' => str_repeat('a', 101)]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['q']);
    }

    public function test_product_resource_exposes_cost_price_for_catalog_sync(): void
    {
        $this->createProduct('Kopi Susu', '1111111111111', 'KOP-001');

        $response = $this->getJson($this->url(['q' => 'kopi']));

        $response->assertOk()
            ->assertJsonPath('data.0.cost_price', 12_000)
            ->assertJsonPath('data.0.price', 18_000);
    }

    private function createProduct(
        string $name,
        string $barcode,
        string $sku,
        bool $active = true,
    ): Product {
        return Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => $name,
            'barcode' => $barcode,
            'sku' => $sku,
            'price' => 18_000,
            'cost_price' => 12_000,
            'stock' => 40,
            'is_active' => $active,
        ]);
    }

    /**
     * @param  array<string, string|int>  $params
     */
    private function url(array $params = []): string
    {
        return '/api/products/search?'.http_build_query([
            'store_id' => $this->storeId,
            ...$params,
        ]);
    }
}

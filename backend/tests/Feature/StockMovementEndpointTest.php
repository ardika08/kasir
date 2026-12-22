<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Store;
use App\Models\Supplier;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockMovementEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $unit = Unit::where('abbreviation', 'pcs')->firstOrFail();
        $supplier = Supplier::factory()->create(['store_id' => $this->store->id]);

        $this->product = Product::factory()->create([
            'store_id' => $this->store->id,
            'unit_id' => $unit->id,
            'supplier_id' => $supplier->id,
            'name' => 'Kopi Susu',
            'stock' => 10,
        ]);

        $this->authenticate($this->store->id);
    }

    public function test_it_records_restock_and_adjustment_movements(): void
    {
        $restock = $this->postJson($this->url(), [
            'store_id' => $this->store->id,
            'type' => 'restock',
            'quantity' => 5,
            'notes' => 'Barang datang dari supplier',
        ]);

        $restock->assertCreated()
            ->assertJsonPath('data.type', 'restock')
            ->assertJsonPath('data.quantity', 5)
            ->assertJsonPath('data.stock_before', 10)
            ->assertJsonPath('data.stock_after', 15)
            ->assertJsonPath('data.notes', 'Barang datang dari supplier')
            ->assertJsonPath('product.stock', 15);

        $adjustment = $this->postJson($this->url(), [
            'store_id' => $this->store->id,
            'type' => 'adjustment',
            'quantity' => -3,
            'notes' => 'Barang rusak',
        ]);

        $adjustment->assertCreated()
            ->assertJsonPath('data.quantity', -3)
            ->assertJsonPath('data.stock_before', 15)
            ->assertJsonPath('data.stock_after', 12)
            ->assertJsonPath('product.stock', 12);

        $this->assertSame(12, $this->product->fresh()->stock);
        $this->assertDatabaseCount('stock_movements', 2);
    }

    public function test_it_rejects_invalid_or_excessive_stock_changes(): void
    {
        $this->postJson($this->url(), [
            'store_id' => $this->store->id,
            'type' => 'restock',
            'quantity' => -1,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);

        $this->postJson($this->url(), [
            'store_id' => $this->store->id,
            'type' => 'adjustment',
            'quantity' => -11,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);

        $this->assertSame(10, $this->product->fresh()->stock);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_it_lists_stock_history_paginated_newest_first(): void
    {
        $this->postJson($this->url(), [
            'store_id' => $this->store->id,
            'type' => 'restock',
            'quantity' => 5,
        ])->assertCreated();

        $this->postJson($this->url(), [
            'store_id' => $this->store->id,
            'type' => 'adjustment',
            'quantity' => -2,
        ])->assertCreated();

        $response = $this->getJson($this->url(['per_page' => 1]));

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.product_id', $this->product->id)
            ->assertJsonPath('data.0.type', 'adjustment')
            ->assertJsonPath('data.0.stock_after', 13);

        $this->getJson($this->url(['per_page' => 10]))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.type', 'restock');
    }

    public function test_it_enforces_store_and_product_ownership(): void
    {
        $this->postJson(
            "/api/products/{$this->product->id}/stock-movements",
            [
                'store_id' => (string) \Illuminate\Support\Str::uuid(),
                'type' => 'restock',
                'quantity' => 1,
            ],
        )->assertNotFound();

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson(
            "/api/products/{$this->product->id}/stock-movements",
        )->assertOk();

        $this->getJson($this->url())
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    /**
     * @param  array<string, string|int>  $params
     */
    private function url(array $params = []): string
    {
        return "/api/products/{$this->product->id}/stock-movements?".http_build_query([
            'store_id' => $this->store->id,
            ...$params,
        ]);
    }
}

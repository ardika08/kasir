<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class OptionalStoreScopeTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Store $otherStore;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $this->otherStore = Store::factory()->create();
        $this->authenticate($this->store->id);
    }

    private function ownProduct(array $overrides = []): Product
    {
        return Product::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 20,
            ...$overrides,
        ]);
    }

    public function test_core_endpoints_work_without_store_id_and_use_account_store(): void
    {
        $otherProduct = Product::factory()->create([
            'store_id' => $this->otherStore->id,
            'name' => 'Produk Toko Lain',
        ]);

        // Produk: buat tanpa store_id.
        $created = $this->postJson('/api/products', [
            'name' => 'Teh Manis',
            'price' => 8_000,
            'stock' => 5,
        ])->assertCreated();
        $productId = $created->json('data.id');
        $this->assertSame($this->store->id, $created->json('data.store_id'));
        $this->assertDatabaseHas('products', ['id' => $productId, 'store_id' => $this->store->id]);

        // Daftar produk: hanya toko akun.
        $this->getJson('/api/products')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $productId);

        // Checkout transaksi tanpa store_id.
        $checkout = $this->postJson('/api/transactions', [
            'items' => [['product_id' => $productId, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 8_000]],
        ])->assertCreated();
        $this->assertDatabaseHas('transactions', [
            'id' => $checkout->json('data.id'),
            'store_id' => $this->store->id,
        ]);

        // Laporan tanpa store_id.
        $period = ['from' => '2026-10-17', 'to' => '2026-10-18'];
        $this->getJson('/api/reports/summary?'.http_build_query($period))
            ->assertOk()
            ->assertJsonPath('meta.store_id', $this->store->id);
        $this->getJson('/api/reports/top-products?'.http_build_query($period))
            ->assertOk()
            ->assertJsonPath('meta.store_id', $this->store->id);
        $this->get('/api/reports/export?'.http_build_query($period))->assertOk();

        // Sync pull tanpa store_id hanya mengembalikan data toko akun.
        $pull = $this->getJson('/api/sync/pull')->assertOk();
        $productIds = collect($pull->json('data.products'))->pluck('id')->all();
        $this->assertContains($productId, $productIds);
        $this->assertNotContains($otherProduct->id, $productIds);

        // Sync push produk baru tanpa store_id.
        $pushProductId = (string) Str::uuid();
        $unit = Unit::query()->where('store_id', $this->store->id)->firstOrFail();
        $this->postJson('/api/sync/push', [
            'products' => [[
                'id' => $pushProductId,
                'name' => 'Roti Bakar',
                'price' => 12_000,
                'stock' => 5,
                'unit_id' => $unit->id,
            ]],
        ])->assertOk()
            ->assertJsonPath('data.products.0.status', 'created');

        $this->assertDatabaseHas('products', [
            'id' => $pushProductId,
            'store_id' => $this->store->id,
        ]);
    }

    public function test_sync_push_transaction_without_store_id_uses_account_store(): void
    {
        $product = $this->ownProduct();

        $txId = (string) Str::uuid();
        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => $txId,
                'items' => [['product_id' => $product->id, 'qty' => 2]],
                'payments' => [['method' => 'cash', 'amount' => 36_000]],
            ]],
        ])->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        $transaction = Transaction::query()->findOrFail($txId);
        $this->assertSame($this->store->id, $transaction->store_id);
    }

    public function test_store_id_from_another_store_returns_404_without_side_effects(): void
    {
        $otherProduct = Product::factory()->create(['store_id' => $this->otherStore->id]);
        $ownProduct = $this->ownProduct();

        $this->getJson('/api/products?store_id='.$this->otherStore->id)->assertNotFound();
        $this->getJson('/api/products/'.$ownProduct->id.'?store_id='.$this->otherStore->id)->assertNotFound();
        $this->getJson('/api/transactions?store_id='.$this->otherStore->id)->assertNotFound();
        $this->postJson('/api/transactions', [
            'store_id' => $this->otherStore->id,
            'items' => [['product_id' => $ownProduct->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
        ])->assertNotFound();
        $this->getJson('/api/sync/pull?store_id='.$this->otherStore->id)->assertNotFound();
        $this->postJson('/api/sync/push', [
            'store_id' => $this->otherStore->id,
            'products' => [[
                'id' => (string) Str::uuid(),
                'name' => 'Selundupan',
                'price' => 1_000,
            ]],
        ])->assertNotFound();
        $this->getJson('/api/reports/summary?store_id='.$this->otherStore->id.'&from=2026-10-17&to=2026-10-18')
            ->assertNotFound();

        $this->assertDatabaseMissing('products', ['name' => 'Selundupan']);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertSame($this->otherStore->id, $otherProduct->fresh()->store_id);
    }

    public function test_invalid_store_id_still_returns_422(): void
    {
        $this->getJson('/api/products?store_id=bukan-uuid')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);

        $this->postJson('/api/sync/push', [
            'store_id' => 'bukan-uuid',
            'transactions' => [],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);
    }
}

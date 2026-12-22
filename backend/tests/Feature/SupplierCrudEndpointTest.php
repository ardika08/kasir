<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use App\Models\Supplier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SupplierCrudEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $this->authenticate($this->store->id);
    }

    public function test_it_lists_searches_and_counts_supplier_products(): void
    {
        $supplier = Supplier::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'CV Sumber Pangan',
        ]);
        Supplier::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'PT Camilan Nusantara',
        ]);
        Supplier::factory()->create([
            'store_id' => (string) Str::uuid(),
            'name' => 'CV Toko Lain',
        ]);

        Product::factory()->count(2)->create([
            'store_id' => $this->store->id,
            'supplier_id' => $supplier->id,
        ]);

        $response = $this->getJson($this->url());
        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.name', 'CV Sumber Pangan')
            ->assertJsonPath('data.0.products_count', 2);

        $this->getJson($this->url(['q' => 'camilan']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'PT Camilan Nusantara');
    }

    public function test_it_creates_and_updates_a_supplier(): void
    {
        $response = $this->postJson('/api/suppliers', [
            'store_id' => $this->store->id,
            'name' => '  CV Baru Sejahtera  ',
            'contact' => '0812-1111-2222',
            'notes' => 'Pemasok beras dan minyak.',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'CV Baru Sejahtera')
            ->assertJsonPath('data.contact', '0812-1111-2222')
            ->assertJsonPath('data.notes', 'Pemasok beras dan minyak.')
            ->assertJsonPath('data.products_count', 0);

        $id = $response->json('data.id');

        $this->putJson("/api/suppliers/{$id}?".http_build_query([
            'store_id' => $this->store->id,
        ]), [
            'store_id' => $this->store->id,
            'name' => 'CV Baru Makmur',
            'contact' => null,
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'CV Baru Makmur')
            ->assertJsonPath('data.contact', null);

        $this->assertDatabaseHas('suppliers', [
            'id' => $id,
            'name' => 'CV Baru Makmur',
        ]);
    }

    public function test_it_validates_unique_name_per_store_and_field_lengths(): void
    {
        Supplier::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'CV Sumber Pangan',
        ]);

        $this->postJson('/api/suppliers', [
            'store_id' => $this->store->id,
            'name' => 'CV Sumber Pangan',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->postJson('/api/suppliers', [
            'store_id' => $this->store->id,
            'name' => 'Supplier Baru',
            'contact' => str_repeat('1', 41),
            'notes' => str_repeat('a', 301),
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['contact', 'notes']);

        // Tidak boleh membuat supplier untuk toko lain; nama sama di toko lain
        // tetap sah bila dibuat langsung di database.
        $otherStore = Store::factory()->create();

        $this->postJson('/api/suppliers', [
            'store_id' => $otherStore->id,
            'name' => 'CV Sumber Pangan',
        ])->assertNotFound();

        Supplier::factory()->create([
            'store_id' => $otherStore->id,
            'name' => 'CV Sumber Pangan',
        ]);

        $this->assertDatabaseHas('suppliers', [
            'store_id' => $otherStore->id,
            'name' => 'CV Sumber Pangan',
        ]);
    }

    public function test_it_shows_a_supplier_and_enforces_store_scope(): void
    {
        $supplier = Supplier::factory()->create(['store_id' => $this->store->id]);

        $this->getJson($this->supplierUrl($supplier))
            ->assertOk()
            ->assertJsonPath('data.id', $supplier->id);

        $this->getJson("/api/suppliers/{$supplier->id}?store_id=".(string) Str::uuid())
            ->assertNotFound();

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson("/api/suppliers/{$supplier->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $supplier->id);
    }

    public function test_product_relation_reflects_updated_supplier_name(): void
    {
        $supplier = Supplier::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Nama Lama',
        ]);
        $product = Product::factory()->create([
            'store_id' => $this->store->id,
            'supplier_id' => $supplier->id,
        ]);

        $this->putJson($this->supplierUrl($supplier), [
            'store_id' => $this->store->id,
            'name' => 'Nama Baru',
        ])->assertOk();

        $this->getJson('/api/products/'.$product->id.'?'.http_build_query([
            'store_id' => $this->store->id,
        ]))
            ->assertOk()
            ->assertJsonPath('data.supplier_name', 'Nama Baru');
    }

    public function test_deleting_a_supplier_used_by_products_is_rejected_and_unused_is_deleted(): void
    {
        $supplier = Supplier::factory()->create(['store_id' => $this->store->id]);
        $products = Product::factory()->count(2)->create([
            'store_id' => $this->store->id,
            'supplier_id' => $supplier->id,
        ]);

        $response = $this->deleteJson($this->supplierUrl($supplier));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['supplier']);
        $this->assertStringContainsString('2 produk', $response->json('errors.supplier.0'));

        $this->assertDatabaseHas('suppliers', ['id' => $supplier->id, 'deleted_at' => null]);

        foreach ($products as $product) {
            $this->assertSame($supplier->id, $product->fresh()->supplier_id);
        }

        $unused = Supplier::factory()->create(['store_id' => $this->store->id]);
        $this->deleteJson($this->supplierUrl($unused))->assertNoContent();
        $this->assertSoftDeleted('suppliers', ['id' => $unused->id]);
    }

    /**
     * @param  array<string, mixed>  $params
     */
    private function url(array $params = []): string
    {
        return '/api/suppliers?'.http_build_query([
            'store_id' => $this->store->id,
            ...$params,
        ]);
    }

    private function supplierUrl(Supplier $supplier): string
    {
        return "/api/suppliers/{$supplier->id}?".http_build_query([
            'store_id' => $this->store->id,
        ]);
    }
}

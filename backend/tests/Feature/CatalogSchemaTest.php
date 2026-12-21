<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use App\Models\Supplier;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class CatalogSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_units_table_is_scoped_per_store_with_default_units(): void
    {
        foreach (['id', 'store_id', 'name', 'abbreviation', 'is_default', 'created_at', 'updated_at'] as $column) {
            $this->assertTrue(Schema::hasColumn('units', $column), "Kolom {$column} tidak ada.");
        }

        $store = Store::factory()->create();
        $otherStore = Store::factory()->create();

        $this->assertSame(8, Unit::where('store_id', $store->id)->count());
        $this->assertSame(8, Unit::where('store_id', $otherStore->id)->count());
        $this->assertSame(
            ['botol', 'bungkus', 'karung', 'kg', 'kotak', 'liter', 'pcs', 'porsi'],
            Unit::where('store_id', $store->id)->orderBy('abbreviation')->pluck('abbreviation')->all(),
        );
        $this->assertTrue(
            Unit::where('store_id', $store->id)->where('abbreviation', 'pcs')->firstOrFail()->is_default,
        );

        $indexes = collect(Schema::getIndexes('units'));
        foreach ([['store_id', 'name'], ['store_id', 'abbreviation']] as $columns) {
            $this->assertTrue($indexes->contains(
                fn (array $index) => $index['unique'] === true && $index['columns'] === $columns,
            ));
        }

        // Dua toko boleh memiliki singkatan yang sama.
        Unit::factory()->create([
            'store_id' => $store->id,
            'name' => 'Satuan Khusus',
            'abbreviation' => 'khs',
        ]);
        Unit::factory()->create([
            'store_id' => $otherStore->id,
            'name' => 'Satuan Khusus',
            'abbreviation' => 'khs',
        ]);

        $this->assertSame(2, Unit::where('abbreviation', 'khs')->count());
    }

    public function test_suppliers_table_has_columns_and_store_unique_constraint(): void
    {
        foreach (['id', 'store_id', 'name', 'contact', 'notes', 'is_default', 'created_at', 'updated_at', 'deleted_at'] as $column) {
            $this->assertTrue(Schema::hasColumn('suppliers', $column), "Kolom {$column} tidak ada.");
        }

        $indexes = collect(Schema::getIndexes('suppliers'));
        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'name'],
        ));
    }

    public function test_products_have_unit_and_supplier_indexes(): void
    {
        $indexes = collect(Schema::getIndexes('products'));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'supplier_id'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'unit_id'],
        ));
    }

    public function test_product_relates_to_store_unit_and_supplier(): void
    {
        $store = Store::factory()->create();
        $unit = Unit::where('store_id', $store->id)->where('abbreviation', 'pcs')->firstOrFail();
        $supplier = Supplier::factory()->create(['store_id' => $store->id]);

        $product = Product::factory()->create([
            'store_id' => $store->id,
            'unit_id' => $unit->id,
            'supplier_id' => $supplier->id,
        ]);

        $this->assertTrue($product->store->is($store));
        $this->assertTrue($product->unit->is($unit));
        $this->assertTrue($product->supplier->is($supplier));
        $this->assertTrue($unit->products->contains($product));
        $this->assertTrue($supplier->products->contains($product));
        $this->assertSame(36, strlen($supplier->id));
    }

    public function test_supplier_can_be_soft_deleted(): void
    {
        $supplier = Supplier::factory()->create();

        $supplier->delete();

        $this->assertSoftDeleted('suppliers', ['id' => $supplier->id]);
        $this->assertNull(Supplier::find($supplier->id));
    }
}

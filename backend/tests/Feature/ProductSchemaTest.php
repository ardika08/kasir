<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ProductSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_products_table_has_offline_catalog_columns(): void
    {
        $this->assertTrue(Schema::hasTable('products'));

        $columns = [
            'id',
            'store_id',
            'unit_id',
            'category_id',
            'supplier_id',
            'name',
            'sku',
            'barcode',
            'price',
            'cost_price',
            'stock',
            'min_stock',
            'image_url',
            'is_active',
            'is_sample',
            'created_at',
            'updated_at',
            'deleted_at',
        ];

        foreach ($columns as $column) {
            $this->assertTrue(
                Schema::hasColumn('products', $column),
                "Kolom {$column} tidak ada pada tabel products.",
            );
        }
    }

    public function test_products_indexes_support_name_sku_and_barcode_lookup(): void
    {
        $indexes = collect(Schema::getIndexes('products'));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'name'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'sku'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'barcode'],
        ));
    }

    public function test_product_uses_uuid_primary_key_and_schema_defaults(): void
    {
        $product = Product::factory()->create(['name' => 'Kopi Susu Gula Aren']);

        $this->assertIsString($product->id);
        $this->assertSame(36, strlen($product->id));
        $this->assertTrue($product->is_active);
        $this->assertFalse($product->is_sample);
        $this->assertNull($product->deleted_at);
    }
}

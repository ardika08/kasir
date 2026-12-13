<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\TestCase;

class CatalogOrderSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_catalog_products_have_required_columns_and_indexes(): void
    {
        $columns = [
            'id',
            'store_id',
            'product_id',
            'is_visible',
            'is_featured',
            'description',
            'sort_order',
            'created_at',
            'updated_at',
        ];

        foreach ($columns as $column) {
            $this->assertTrue(Schema::hasColumn('catalog_products', $column), "Kolom {$column} tidak ada.");
        }

        $indexes = collect(Schema::getIndexes('catalog_products'));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'product_id'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'is_visible', 'sort_order'],
        ));
    }

    public function test_orders_have_required_columns_and_cashier_indexes(): void
    {
        $columns = [
            'id',
            'store_id',
            'order_number',
            'status',
            'source',
            'buyer_name',
            'buyer_phone',
            'notes',
            'subtotal',
            'total',
            'item_count',
            'transaction_id',
            'placed_at',
            'processed_at',
            'created_at',
            'updated_at',
        ];

        foreach ($columns as $column) {
            $this->assertTrue(Schema::hasColumn('orders', $column), "Kolom {$column} tidak ada.");
        }

        $indexes = collect(Schema::getIndexes('orders'));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'order_number'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'status', 'placed_at'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'buyer_phone'],
        ));
    }

    public function test_order_defaults_are_applied(): void
    {
        $storeId = (string) Str::uuid();
        $orderId = (string) Str::uuid();
        $now = now();

        DB::table('orders')->insert([
            'id' => $orderId,
            'store_id' => $storeId,
            'order_number' => 'ORD-0001',
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '081234567890',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $order = DB::table('orders')->where('id', $orderId)->first();

        $this->assertSame('new', $order->status);
        $this->assertSame('catalog', $order->source);
        $this->assertSame(0.0, (float) $order->subtotal);
        $this->assertSame(0.0, (float) $order->total);
        $this->assertSame(0, (int) $order->item_count);
        $this->assertNotNull($order->placed_at);
    }

    public function test_order_items_cascade_when_order_is_deleted(): void
    {
        $storeId = (string) Str::uuid();
        $orderId = (string) Str::uuid();
        $now = now();

        DB::table('orders')->insert([
            'id' => $orderId,
            'store_id' => $storeId,
            'order_number' => 'ORD-0002',
            'buyer_name' => 'Pak Budi',
            'buyer_phone' => '081298765432',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        DB::table('order_items')->insert([
            [
                'id' => (string) Str::uuid(),
                'order_id' => $orderId,
                'product_id' => (string) Str::uuid(),
                'name' => 'Kopi Susu Gula Aren',
                'sku' => 'KOP-001',
                'unit' => 'pcs',
                'price' => 18000,
                'quantity' => 2,
                'subtotal' => 36000,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'id' => (string) Str::uuid(),
                'order_id' => $orderId,
                'product_id' => null,
                'name' => 'Roti Bakar Cokelat',
                'sku' => null,
                'unit' => 'porsi',
                'price' => 15000,
                'quantity' => 1,
                'subtotal' => 15000,
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);

        $this->assertDatabaseCount('order_items', 2);

        DB::table('orders')->where('id', $orderId)->delete();

        $this->assertDatabaseCount('order_items', 0);
    }
}

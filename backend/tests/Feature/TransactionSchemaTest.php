<?php

namespace Tests\Feature;

use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class TransactionSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_transaction_tables_have_required_columns(): void
    {
        $transactionColumns = [
            'id',
            'store_id',
            'user_id',
            'customer_name',
            'cashier_name',
            'transaction_number',
            'subtotal',
            'item_discount_total',
            'order_discount_type',
            'order_discount_value',
            'discount_total',
            'total',
            'paid_total',
            'change_total',
            'status',
            'source',
            'notes',
            'is_sample',
            'occurred_at',
            'created_at',
            'updated_at',
            'deleted_at',
        ];

        foreach ($transactionColumns as $column) {
            $this->assertTrue(Schema::hasColumn('transactions', $column), "Kolom {$column} tidak ada.");
        }

        $itemColumns = [
            'id',
            'transaction_id',
            'product_id',
            'product_name',
            'sku',
            'unit_name',
            'qty',
            'unit_price',
            'gross_amount',
            'discount_type',
            'discount_value',
            'discount_amount',
            'subtotal',
            'created_at',
            'updated_at',
        ];

        foreach ($itemColumns as $column) {
            $this->assertTrue(Schema::hasColumn('transaction_items', $column), "Kolom {$column} tidak ada.");
        }
    }

    public function test_transactions_are_unique_per_store_and_indexed_by_occurred_at(): void
    {
        $indexes = collect(Schema::getIndexes('transactions'));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'transaction_number'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'occurred_at'],
        ));
    }

    public function test_real_and_sample_scopes_separate_transactions(): void
    {
        Transaction::factory()->create(['is_sample' => false]);
        Transaction::factory()->sample()->create();

        $this->assertSame(1, Transaction::real()->count());
        $this->assertSame(1, Transaction::sample()->count());
        $this->assertSame(2, Transaction::count());
    }

    public function test_transaction_items_cascade_when_transaction_is_force_deleted(): void
    {
        $transaction = Transaction::factory()->create();
        TransactionItem::factory()->count(2)->create(['transaction_id' => $transaction->id]);

        $this->assertCount(2, $transaction->fresh()->items);

        $transaction->forceDelete();

        $this->assertDatabaseMissing('transactions', ['id' => $transaction->id]);
        $this->assertDatabaseCount('transaction_items', 0);
    }

    public function test_transaction_and_item_totals_are_cast_and_related(): void
    {
        $transaction = Transaction::factory()->create(['total' => 75_000]);
        $item = TransactionItem::factory()->create([
            'transaction_id' => $transaction->id,
            'qty' => 3,
            'unit_price' => 25_000,
            'gross_amount' => 75_000,
            'subtotal' => 75_000,
        ]);

        $this->assertSame(36, strlen($transaction->id));
        $this->assertSame('75000.00', $transaction->total);
        $this->assertSame('75000.00', $item->subtotal);
        $this->assertTrue($transaction->items()->whereKey($item->id)->exists());
    }
}

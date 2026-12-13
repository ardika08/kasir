<?php

namespace Tests\Feature;

use App\Models\OpenBill;
use App\Models\OpenBillItem;
use App\Models\Transaction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class OpenBillSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_open_bill_tables_have_required_columns(): void
    {
        $billColumns = [
            'id',
            'store_id',
            'user_id',
            'customer_name',
            'subtotal',
            'item_discount_total',
            'order_discount_type',
            'order_discount_value',
            'discount_total',
            'total',
            'status',
            'completed_transaction_id',
            'is_sample',
            'created_at',
            'updated_at',
            'deleted_at',
        ];

        foreach ($billColumns as $column) {
            $this->assertTrue(Schema::hasColumn('open_bills', $column), "Kolom {$column} tidak ada.");
        }

        $itemColumns = [
            'id',
            'open_bill_id',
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
            $this->assertTrue(Schema::hasColumn('open_bill_items', $column), "Kolom {$column} tidak ada.");
        }
    }

    public function test_open_bills_are_indexed_for_the_cashier_list(): void
    {
        $indexes = collect(Schema::getIndexes('open_bills'));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'status', 'created_at'],
        ));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'updated_at'],
        ));
    }

    public function test_open_bill_items_cascade_when_bill_is_force_deleted(): void
    {
        $bill = OpenBill::factory()->create();
        OpenBillItem::factory()->count(3)->create(['open_bill_id' => $bill->id]);

        $this->assertCount(3, $bill->fresh()->items);

        $bill->forceDelete();

        $this->assertDatabaseCount('open_bills', 0);
        $this->assertDatabaseCount('open_bill_items', 0);
    }

    public function test_completed_transaction_link_is_nulled_when_transaction_is_deleted(): void
    {
        $transaction = Transaction::factory()->create();
        $bill = OpenBill::factory()->create([
            'status' => 'completed',
            'completed_transaction_id' => $transaction->id,
        ]);

        $this->assertTrue($bill->completedTransaction->is($transaction));

        $transaction->forceDelete();

        $this->assertNull($bill->fresh()->completed_transaction_id);
    }

    public function test_open_bill_defaults_and_casts(): void
    {
        $bill = OpenBill::factory()->create([
            'customer_name' => null,
            'total' => 42_500,
        ]);

        $this->assertSame(36, strlen($bill->id));
        $this->assertSame('open', $bill->status);
        $this->assertNull($bill->customer_name);
        $this->assertSame('42500.00', $bill->total);
    }
}

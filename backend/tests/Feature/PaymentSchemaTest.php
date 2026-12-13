<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Transaction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class PaymentSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_payments_table_has_required_columns(): void
    {
        $columns = [
            'id',
            'transaction_id',
            'method',
            'amount',
            'tendered_amount',
            'change_amount',
            'reference_number',
            'notes',
            'paid_at',
            'created_at',
            'updated_at',
        ];

        foreach ($columns as $column) {
            $this->assertTrue(Schema::hasColumn('payments', $column), "Kolom {$column} tidak ada.");
        }
    }

    public function test_payments_support_multiple_methods_per_transaction(): void
    {
        $transaction = Transaction::factory()->create(['total' => 100_000]);

        Payment::factory()->create([
            'transaction_id' => $transaction->id,
            'method' => 'cash',
            'amount' => 40_000,
        ]);

        Payment::factory()->create([
            'transaction_id' => $transaction->id,
            'method' => 'qris',
            'amount' => 60_000,
        ]);

        $this->assertCount(2, $transaction->payments);
        $this->assertSame(100_000.0, (float) $transaction->payments()->sum('amount'));
    }

    public function test_payment_is_cascade_deleted_with_transaction(): void
    {
        $payment = Payment::factory()->create();

        $payment->transaction->forceDelete();

        $this->assertDatabaseMissing('payments', ['id' => $payment->id]);
    }

    public function test_cash_payment_stores_tendered_amount_and_change(): void
    {
        $payment = Payment::factory()->create([
            'method' => 'cash',
            'amount' => 43_000,
            'tendered_amount' => 50_000,
            'change_amount' => 7_000,
        ]);

        $this->assertSame('cash', $payment->method);
        $this->assertSame('50000.00', $payment->tendered_amount);
        $this->assertSame('7000.00', $payment->change_amount);
        $this->assertSame(36, strlen($payment->id));
    }
}

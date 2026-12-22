<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class TransactionDetailEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = (string) Str::uuid();
        $this->authenticate($this->storeId);
    }

    public function test_it_returns_a_complete_transaction_detail(): void
    {
        $transaction = $this->createTransaction();

        $response = $this->getJson(
            "/api/transactions/{$transaction->id}?".http_build_query([
                'store_id' => $this->storeId,
            ]),
        );

        $response->assertOk()
            ->assertJsonPath('data.id', $transaction->id)
            ->assertJsonPath('data.transaction_number', 'TRX-DETAIL-001')
            ->assertJsonPath('data.customer_name', 'Bu Sari')
            ->assertJsonPath('data.cashier_name', 'Andi')
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.subtotal', 50_000)
            ->assertJsonPath('data.discount_total', 1_000)
            ->assertJsonPath('data.total', 49_000)
            ->assertJsonPath('data.paid_total', 49_000)
            ->assertJsonCount(2, 'data.items')
            ->assertJsonCount(1, 'data.payments')
            ->assertJsonPath('data.items.0.product_name', 'Kopi Susu')
            ->assertJsonPath('data.items.1.product_name', 'Roti Bakar')
            ->assertJsonPath('data.payments.0.method', 'cash')
            ->assertJsonPath('data.payments.0.change_amount', 1_000);
    }

    public function test_it_returns_not_found_for_another_store(): void
    {
        $transaction = $this->createTransaction();

        $this->getJson(
            "/api/transactions/{$transaction->id}?".http_build_query([
                'store_id' => (string) Str::uuid(),
            ]),
        )->assertNotFound();
    }

    public function test_it_returns_not_found_for_missing_or_deleted_transaction(): void
    {
        $transaction = $this->createTransaction();
        $transaction->delete();

        $this->getJson(
            "/api/transactions/{$transaction->id}?".http_build_query([
                'store_id' => $this->storeId,
            ]),
        )->assertNotFound();

        $this->getJson(
            '/api/transactions/'.(string) Str::uuid().'?'.http_build_query([
                'store_id' => $this->storeId,
            ]),
        )->assertNotFound();
    }

    public function test_it_validates_store_parameter(): void
    {
        $transaction = $this->createTransaction();

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson("/api/transactions/{$transaction->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $transaction->id);

        $this->getJson(
            "/api/transactions/{$transaction->id}?store_id=bukan-uuid",
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);
    }

    private function createTransaction(): Transaction
    {
        $transaction = Transaction::factory()->create([
            'store_id' => $this->storeId,
            'transaction_number' => 'TRX-DETAIL-001',
            'customer_name' => 'Bu Sari',
            'cashier_name' => 'Andi',
            'occurred_at' => Carbon::parse('2026-10-18 14:32:00'),
            'subtotal' => 50_000,
            'discount_total' => 1_000,
            'total' => 49_000,
            'paid_total' => 49_000,
            'change_total' => 1_000,
        ]);

        TransactionItem::factory()->create([
            'transaction_id' => $transaction->id,
            'product_name' => 'Kopi Susu',
            'qty' => 1,
            'unit_price' => 20_000,
            'gross_amount' => 20_000,
            'discount_amount' => 0,
            'subtotal' => 20_000,
        ]);

        TransactionItem::factory()->create([
            'transaction_id' => $transaction->id,
            'product_name' => 'Roti Bakar',
            'qty' => 2,
            'unit_price' => 15_000,
            'gross_amount' => 30_000,
            'discount_amount' => 1_000,
            'subtotal' => 29_000,
        ]);

        Payment::factory()->create([
            'transaction_id' => $transaction->id,
            'method' => 'cash',
            'amount' => 49_000,
            'tendered_amount' => 50_000,
            'change_amount' => 1_000,
            'paid_at' => Carbon::parse('2026-10-18 14:32:00'),
        ]);

        return $transaction;
    }
}

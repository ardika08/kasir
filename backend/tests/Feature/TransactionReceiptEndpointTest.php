<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class TransactionReceiptEndpointTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_builds_a_receipt_with_latest_store_identity_and_free_watermark(): void
    {
        $store = Store::factory()->create([
            'id' => (string) Str::uuid(),
            'name' => 'Warung Sinar Jaya',
            'address' => 'Jl. Merdeka No. 21, Bandung',
            'phone' => '0812-3456-7890',
            'plan' => 'free',
            'receipt_width' => '80mm',
            'timezone' => 'Asia/Jakarta',
        ]);
        $transaction = $this->createTransaction($store->id, 'TRX-RECEIPT-001');

        $response = $this->getJson(
            "/api/transactions/{$transaction->id}/receipt?".http_build_query([
                'store_id' => $store->id,
            ]),
        );

        $response->assertOk()
            ->assertJsonPath('data.store.name', 'Warung Sinar Jaya')
            ->assertJsonPath('data.store.address', 'Jl. Merdeka No. 21, Bandung')
            ->assertJsonPath('data.store.phone', '0812-3456-7890')
            ->assertJsonPath('data.store.initials', 'WS')
            ->assertJsonPath('data.store.plan', 'free')
            ->assertJsonPath('data.store.receipt_width', '80mm')
            ->assertJsonPath('data.watermark.brand', 'KasirPro')
            ->assertJsonPath('data.watermark.tagline', 'Lebih dari Sekadar Kasir.')
            ->assertJsonPath('data.transaction.transaction_number', 'TRX-RECEIPT-001')
            ->assertJsonPath('data.transaction.customer_name', 'Bu Sari')
            ->assertJsonPath('data.transaction.cashier_name', 'Andi')
            ->assertJsonPath('data.transaction.total', 49_000)
            ->assertJsonCount(2, 'data.items')
            ->assertJsonCount(1, 'data.payments')
            ->assertJsonPath('data.payments.0.label', 'Tunai')
            ->assertJsonPath('data.payments.0.change_amount', 1_000);

        $text = $response->json('data.text');
        $this->assertStringContainsString('Warung Sinar Jaya', $text);
        $this->assertStringContainsString('STRUK PEMBAYARAN', $text);
        $this->assertStringContainsString('TOTAL: Rp49.000', $text);
        $this->assertStringContainsString('Kopi Susu', $text);
        $this->assertStringContainsString('KasirPro — Lebih dari Sekadar Kasir.', $text);

        $store->update([
            'name' => 'Warung Sinar Jaya Baru',
            'address' => 'Jl. Baru No. 1',
            'plan' => 'premium',
            'receipt_width' => '58mm',
        ]);

        $updated = $this->getJson(
            "/api/transactions/{$transaction->id}/receipt?".http_build_query([
                'store_id' => $store->id,
            ]),
        );

        $updated->assertOk()
            ->assertJsonPath('data.store.name', 'Warung Sinar Jaya Baru')
            ->assertJsonPath('data.store.receipt_width', '58mm')
            ->assertJsonPath('data.watermark', null);

        $this->assertStringNotContainsString(
            'KasirPro — Lebih dari Sekadar Kasir.',
            $updated->json('data.text'),
        );
    }

    public function test_it_requires_the_transaction_to_belong_to_the_store(): void
    {
        $store = Store::factory()->create();
        $transaction = $this->createTransaction($store->id, 'TRX-RECEIPT-002');

        $this->getJson(
            "/api/transactions/{$transaction->id}/receipt?".http_build_query([
                'store_id' => (string) Str::uuid(),
            ]),
        )->assertNotFound();

        // Tanpa store_id pun tetap memakai toko akun, transaksi toko lain 404.
        $this->authenticate(Store::factory()->create()->id);
        $this->getJson("/api/transactions/{$transaction->id}/receipt")
            ->assertNotFound();
    }

    public function test_it_returns_not_found_when_store_profile_is_missing(): void
    {
        $transaction = $this->createTransaction((string) Str::uuid(), 'TRX-RECEIPT-003');

        $this->getJson(
            "/api/transactions/{$transaction->id}/receipt?".http_build_query([
                'store_id' => $transaction->store_id,
            ]),
        )->assertNotFound();
    }

    private function createTransaction(string $storeId, string $number): Transaction
    {
        $this->authenticate($storeId);

        $transaction = Transaction::factory()->create([
            'store_id' => $storeId,
            'transaction_number' => $number,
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
            'unit_name' => 'pcs',
            'qty' => 1,
            'unit_price' => 20_000,
            'gross_amount' => 20_000,
            'discount_amount' => 0,
            'subtotal' => 20_000,
        ]);

        TransactionItem::factory()->create([
            'transaction_id' => $transaction->id,
            'product_name' => 'Roti Bakar',
            'unit_name' => 'porsi',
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

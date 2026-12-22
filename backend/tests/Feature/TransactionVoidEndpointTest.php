<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class TransactionVoidEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = Store::factory()->create()->id;
    }

    public function test_owner_can_void_completed_transaction_and_stock_returns_once(): void
    {
        $owner = $this->authenticate($this->storeId, User::ROLE_OWNER, 'Bu Owner');
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'stock' => 7.5,
        ]);
        $transaction = $this->createTransaction('completed', [$product->id => 2.5]);

        $response = $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Salah input pesanan',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.id', $transaction->id)
            ->assertJsonPath('data.status', 'voided')
            ->assertJsonPath('data.void_reason', 'Salah input pesanan')
            ->assertJsonPath('data.voided_by', $owner->id)
            ->assertJsonPath('data.voided_by_name', 'Bu Owner')
            ->assertJsonPath('message', 'Transaksi dibatalkan. Stok produk sudah dikembalikan.');

        $this->assertNotNull($response->json('data.voided_at'));
        $this->assertSame(10.0, (float) $product->fresh()->stock);

        $movement = StockMovement::query()
            ->where('reference_type', 'transaction')
            ->where('reference_id', $transaction->id)
            ->where('type', 'void')
            ->first();

        $this->assertNotNull($movement);
        $this->assertSame(2.5, (float) $movement->quantity);
        $this->assertSame('Pembatalan transaksi TRX-VOID-001', $movement->notes);
        $this->assertSame($owner->id, $movement->user_id);
    }

    public function test_admin_can_void_completed_transaction(): void
    {
        $admin = $this->authenticate($this->storeId, User::ROLE_ADMIN, 'Admin Toko');
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'stock' => 3,
        ]);
        $transaction = $this->createTransaction('completed', [$product->id => 1]);

        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Pelanggan batal beli',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'voided')
            ->assertJsonPath('data.voided_by', $admin->id);

        $this->assertSame(4.0, (float) $product->fresh()->stock);
    }

    public function test_cashier_and_warehouse_cannot_void(): void
    {
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'stock' => 5,
        ]);
        $transaction = $this->createTransaction('completed', [$product->id => 1]);

        $this->authenticate($this->storeId, User::ROLE_CASHIER, 'Kasir');
        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Coba batal',
        ])->assertForbidden();

        $this->authenticate($this->storeId, User::ROLE_WAREHOUSE, 'Gudang');
        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Coba batal',
        ])->assertForbidden();

        $this->assertSame('completed', $transaction->fresh()->status);
        $this->assertSame(5.0, (float) $product->fresh()->stock);
        $this->assertSame(0, StockMovement::query()->where('type', 'void')->count());
    }

    public function test_transaction_from_another_store_returns_not_found(): void
    {
        $this->authenticate($this->storeId);
        $otherStoreId = (string) Str::uuid();
        $product = Product::factory()->create([
            'store_id' => $otherStoreId,
            'stock' => 5,
        ]);
        $transaction = $this->createTransaction('completed', [$product->id => 1], $otherStoreId);

        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Coba batal',
        ])->assertNotFound();

        $this->assertSame('completed', $transaction->fresh()->status);
        $this->assertSame(5.0, (float) $product->fresh()->stock);
    }

    public function test_void_is_idempotent_and_stock_returns_only_once(): void
    {
        $this->authenticate($this->storeId);
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'stock' => 8,
        ]);
        $transaction = $this->createTransaction('completed', [$product->id => 3]);

        $first = $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Salah input',
        ]);
        $first->assertOk()->assertJsonPath('data.status', 'voided');

        $second = $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Salah input lagi',
        ]);
        $second->assertOk()
            ->assertJsonPath('data.status', 'voided')
            ->assertJsonPath('data.void_reason', 'Salah input')
            ->assertJsonPath('message', 'Transaksi sudah dibatalkan.');

        $this->assertSame(11.0, (float) $product->fresh()->stock);
        $this->assertSame(
            1,
            StockMovement::query()
                ->where('reference_type', 'transaction')
                ->where('reference_id', $transaction->id)
                ->where('type', 'void')
                ->count(),
        );
    }

    public function test_open_bill_cannot_be_voided(): void
    {
        $this->authenticate($this->storeId);
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'stock' => 5,
        ]);
        $transaction = $this->createTransaction('open', [$product->id => 1]);

        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => 'Batalkan open bill',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->assertSame('open', $transaction->fresh()->status);
        $this->assertSame(5.0, (float) $product->fresh()->stock);
    }

    public function test_reason_is_required(): void
    {
        $this->authenticate($this->storeId);
        $transaction = $this->createTransaction('completed');

        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => '   ',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        $this->postJson($this->url($transaction), [
            'store_id' => $this->storeId,
            'reason' => str_repeat('a', 501),
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        $this->assertSame('completed', $transaction->fresh()->status);
    }

    /**
     * @param  array<string, float>  $productQuantities
     */
    private function createTransaction(
        string $status,
        array $productQuantities = [],
        ?string $storeId = null,
    ): Transaction {
        $storeId ??= $this->storeId;

        $transaction = Transaction::factory()->create([
            'store_id' => $storeId,
            'transaction_number' => 'TRX-VOID-001',
            'customer_name' => 'Bu Sari',
            'cashier_name' => 'Andi',
            'status' => $status,
            'subtotal' => 50_000,
            'discount_total' => 0,
            'total' => 50_000,
            'paid_total' => $status === 'open' ? 0 : 50_000,
            'occurred_at' => Carbon::parse('2026-10-18 14:32:00'),
        ]);

        if ($productQuantities === []) {
            $productQuantities = [null => 1];
        }

        foreach ($productQuantities as $productId => $qty) {
            TransactionItem::factory()->create([
                'transaction_id' => $transaction->id,
                'product_id' => $productId === '' ? null : ($productId ?: null),
                'product_name' => 'Kopi Susu',
                'qty' => $qty,
                'unit_price' => 20_000,
                'gross_amount' => $qty * 20_000,
                'discount_amount' => 0,
                'subtotal' => $qty * 20_000,
            ]);
        }

        if ($status !== 'open') {
            Payment::factory()->create([
                'transaction_id' => $transaction->id,
                'method' => 'cash',
                'amount' => 50_000,
                'tendered_amount' => 50_000,
                'change_amount' => 0,
                'paid_at' => Carbon::parse('2026-10-18 14:32:00'),
            ]);
        }

        return $transaction;
    }

    private function url(Transaction $transaction): string
    {
        return "/api/transactions/{$transaction->id}/void";
    }
}

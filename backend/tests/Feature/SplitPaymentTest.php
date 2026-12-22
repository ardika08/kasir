<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Aturan pembayaran split (lebih dari satu metode per transaksi) yang sama
 * untuk checkout langsung, Open Bill, dan antrean sinkron offline.
 */
class SplitPaymentTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = Store::factory()->create([
            'catalog_slug' => 'toko-split',
            'catalog_active' => true,
        ])->id;
        $this->authenticate($this->storeId, User::ROLE_CASHIER, 'Kasir Sari');
        $this->product = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 50,
            'is_active' => true,
        ]);
    }

    public function test_checkout_records_qris_plus_cash_with_change_only_from_cash(): void
    {
        $response = $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 3]],
            'payments' => [
                ['method' => 'cash', 'amount' => 34_000, 'tendered_amount' => 50_000],
                // Klien nakal mengirim kembalian untuk QRIS: server mengabaikannya.
                ['method' => 'qris', 'amount' => 20_000, 'tendered_amount' => 25_000, 'change_amount' => 5_000],
            ],
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.total', 54_000)
            ->assertJsonPath('data.paid_total', 54_000)
            ->assertJsonPath('data.change_total', 16_000)
            ->assertJsonCount(2, 'data.payments')
            ->assertJsonPath('data.payments.0.method', 'cash')
            ->assertJsonPath('data.payments.0.tendered_amount', 50_000)
            ->assertJsonPath('data.payments.0.change_amount', 16_000)
            ->assertJsonPath('data.payments.1.method', 'qris')
            ->assertJsonPath('data.payments.1.amount', 20_000)
            ->assertJsonPath('data.payments.1.tendered_amount', null)
            ->assertJsonPath('data.payments.1.change_amount', 0);

        $this->assertDatabaseCount('payments', 2);
    }

    public function test_checkout_accepts_three_methods_that_sum_to_total(): void
    {
        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 3]],
            'payments' => [
                ['method' => 'cash', 'amount' => 4_000, 'tendered_amount' => 5_000],
                ['method' => 'qris', 'amount' => 20_000],
                ['method' => 'card', 'amount' => 30_000],
            ],
        ])
            ->assertCreated()
            ->assertJsonCount(3, 'data.payments')
            ->assertJsonPath('data.change_total', 1_000);
    }

    public function test_checkout_rejects_split_that_does_not_match_total(): void
    {
        // Kurang dari total.
        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'qris', 'amount' => 20_000],
                ['method' => 'cash', 'amount' => 10_000, 'tendered_amount' => 20_000],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments']);

        // Lebih dari total: kelebihan tidak boleh "jadi kembalian" lewat amount.
        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'qris', 'amount' => 30_000],
                ['method' => 'cash', 'amount' => 10_000, 'tendered_amount' => 10_000],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments']);

        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('payments', 0);
    }

    public function test_non_cash_cannot_exceed_total_or_produce_change(): void
    {
        // QRIS 40.000 untuk total 36.000: tidak ada kembalian dari QRIS.
        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'qris', 'amount' => 40_000, 'change_amount' => 4_000],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments']);

        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'transfer', 'amount' => 40_000],
                ['method' => 'cash', 'amount' => 0, 'tendered_amount' => 0],
            ],
        ])->assertUnprocessable();

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_cash_part_must_be_covered_by_tendered_amount(): void
    {
        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'qris', 'amount' => 20_000],
                ['method' => 'cash', 'amount' => 16_000, 'tendered_amount' => 10_000],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments.1.tendered_amount']);
    }

    public function test_split_rejects_duplicate_methods_zero_parts_and_unknown_methods(): void
    {
        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'cash', 'amount' => 16_000],
                ['method' => 'cash', 'amount' => 20_000],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments.1.method']);

        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'qris', 'amount' => 36_000],
                ['method' => 'card', 'amount' => 0],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments.1.amount']);

        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => [
                ['method' => 'qris', 'amount' => 20_000],
                ['method' => 'gopay', 'amount' => 16_000],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments.1.method']);

        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
            'payments' => array_fill(0, 6, ['method' => 'cash', 'amount' => 6_000]),
        ])->assertUnprocessable()->assertJsonValidationErrors(['payments']);

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_sync_push_stores_all_split_payments_exactly_once(): void
    {
        $payload = [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'transaction_number' => 'TRX-SPLIT1',
                'items' => [['product_id' => $this->product->id, 'qty' => 3]],
                'payments' => [
                    ['method' => 'cash', 'amount' => 14_000, 'tendered_amount' => 20_000, 'change_amount' => 6_000],
                    ['method' => 'qris', 'amount' => 20_000],
                    ['method' => 'transfer', 'amount' => 20_000],
                ],
            ]],
        ];

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'existing');

        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseCount('payments', 3);

        $transaction = Transaction::query()->with('payments')->firstOrFail();
        $this->assertSame('54000.00', $transaction->paid_total);
        $this->assertSame('6000.00', $transaction->change_total);
        $this->assertSame(
            ['cash' => '6000.00', 'qris' => '0.00', 'transfer' => '0.00'],
            $transaction->payments->pluck('change_amount', 'method')->all(),
        );
        $this->assertNull(Payment::query()->where('method', 'qris')->value('tendered_amount'));
        $this->assertSame(47, $this->product->fresh()->stock);
    }

    public function test_sync_push_rejects_invalid_split_without_writing_anything(): void
    {
        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $this->product->id, 'qty' => 2]],
                'payments' => [
                    ['method' => 'qris', 'amount' => 40_000],
                    ['method' => 'cash', 'amount' => 0, 'tendered_amount' => 0],
                ],
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['transactions.0.payments.1.amount']);

        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $this->product->id, 'qty' => 2]],
                'payments' => [
                    ['method' => 'qris', 'amount' => 20_000],
                    ['method' => 'cash', 'amount' => 20_000, 'tendered_amount' => 20_000],
                ],
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['transactions.0.payments']);

        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $this->product->id, 'qty' => 2]],
                'payments' => [
                    ['method' => 'qris', 'amount' => 20_000],
                    ['method' => 'ovo', 'amount' => 16_000],
                ],
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['transactions.0.payments.1.method']);

        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('payments', 0);
        $this->assertSame(50, $this->product->fresh()->stock);
    }

    public function test_open_bill_can_be_paid_with_split_via_rest_and_sync(): void
    {
        $restBill = $this->postJson('/api/open-bills', [
            'customer_name' => 'Bu Sari',
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
        ])->assertCreated();

        $this->postJson("/api/open-bills/{$restBill->json('data.id')}/complete", [
            'payments' => [
                ['method' => 'cash', 'amount' => 16_000, 'tendered_amount' => 20_000],
                ['method' => 'qris', 'amount' => 20_000],
            ],
        ])
            ->assertCreated()
            ->assertJsonCount(2, 'data.payments')
            ->assertJsonPath('data.change_total', 4_000);

        $syncBill = $this->postJson('/api/open-bills', [
            'customer_name' => 'Pak Budi',
            'items' => [['product_id' => $this->product->id, 'qty' => 1]],
        ])->assertCreated();

        $payload = [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'open_bill_id' => $syncBill->json('data.id'),
                'source' => 'open_bill',
                'items' => [['product_id' => $this->product->id, 'qty' => 1]],
                'payments' => [
                    ['method' => 'cash', 'amount' => 8_000, 'tendered_amount' => 10_000],
                    ['method' => 'card', 'amount' => 10_000],
                ],
            ]],
        ];

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');
        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'existing');

        $this->assertDatabaseCount('transactions', 2);
        $this->assertDatabaseCount('payments', 4);
    }

    public function test_split_payments_are_listed_in_canonical_method_order(): void
    {
        $id = $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->product->id, 'qty' => 3]],
            'payments' => [
                ['method' => 'card', 'amount' => 10_000],
                ['method' => 'transfer', 'amount' => 10_000],
                ['method' => 'qris', 'amount' => 20_000],
                ['method' => 'cash', 'amount' => 14_000, 'tendered_amount' => 20_000],
            ],
        ])->assertCreated()->json('data.id');

        $this->getJson("/api/transactions/{$id}")
            ->assertOk()
            ->assertJsonPath('data.payments.0.method', 'cash')
            ->assertJsonPath('data.payments.1.method', 'qris')
            ->assertJsonPath('data.payments.2.method', 'transfer')
            ->assertJsonPath('data.payments.3.method', 'card');

        $this->assertSame(
            ['cash', 'qris', 'transfer', 'card'],
            Transaction::query()->findOrFail($id)->payments->pluck('method')->all(),
        );
    }

    public function test_wa_order_conversion_rejects_split_instead_of_dropping_payments(): void
    {
        $orderId = $this->postJson('/api/catalog/toko-split/orders', [
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'items' => [['product_id' => $this->product->id, 'qty' => 2]],
        ])->assertCreated()->json('data.id');
        $order = Order::query()->with('items')->findOrFail($orderId);

        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'order_id' => $order->id,
                'items' => [['product_id' => $this->product->id, 'qty' => 2]],
                'payments' => [
                    ['method' => 'qris', 'amount' => 20_000],
                    ['method' => 'cash', 'amount' => 16_000, 'tendered_amount' => 20_000],
                ],
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['transactions.0.payments']);

        $this->assertDatabaseCount('transactions', 0);
        $this->assertNotSame('completed', $order->fresh()->status);
        $this->assertNull($order->fresh()->transaction_id);
    }
}

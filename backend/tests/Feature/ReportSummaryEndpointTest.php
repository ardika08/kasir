<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Product;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReportSummaryEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = (string) Str::uuid();
        $this->authenticate($this->storeId);
    }

    public function test_it_returns_summary_and_daily_monthly_trends(): void
    {
        $coffee = $this->createProduct('Kopi Susu', 18_000);
        $rice = $this->createProduct('Nasi Goreng', 25_000);

        $this->createTransaction('2026-10-17 09:00:00', 100_000, 0, 100_000, 100_000, ['cash' => 100_000], [
            [$coffee, 2, 50_000, 0, 100_000],
        ]);
        $this->createTransaction('2026-10-17 15:00:00', 50_000, 5_000, 45_000, 45_000, ['qris' => 45_000], [
            [$rice, 1, 50_000, 5_000, 45_000],
        ]);
        $this->createTransaction('2026-10-18 11:00:00', 50_000, 0, 50_000, 50_000, ['cash' => 30_000, 'transfer' => 20_000], [
            [$coffee, 1, 50_000, 0, 50_000],
        ]);

        $this->createTransaction('2026-10-17 12:00:00', 80_000, 0, 80_000, 80_000, ['cash' => 80_000], [], 'voided');
        $this->createTransaction('2026-10-17 13:00:00', 90_000, 0, 90_000, 90_000, ['cash' => 90_000], [], 'completed', true);

        $response = $this->getJson($this->url('2026-10-17', '2026-10-18'));

        $response->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 3)
            ->assertJsonPath('data.summary.items_sold', 4)
            ->assertJsonPath('data.summary.subtotal', 200_000)
            ->assertJsonPath('data.summary.discount_total', 5_000)
            ->assertJsonPath('data.summary.total', 195_000)
            ->assertJsonPath('data.summary.cash_in', 195_000)
            ->assertJsonPath('data.summary.by_method.cash', 130_000)
            ->assertJsonPath('data.summary.by_method.qris', 45_000)
            ->assertJsonPath('data.summary.by_method.transfer', 20_000)
            ->assertJsonPath('data.summary.by_method.card', 0)
            ->assertJsonCount(2, 'data.daily_trend')
            ->assertJsonPath('data.daily_trend.0.date', '2026-10-17')
            ->assertJsonPath('data.daily_trend.0.total', 145_000)
            ->assertJsonPath('data.daily_trend.0.transactions_count', 2)
            ->assertJsonPath('data.daily_trend.1.date', '2026-10-18')
            ->assertJsonCount(1, 'data.monthly_trend')
            ->assertJsonPath('data.monthly_trend.0.period', '2026-10')
            ->assertJsonPath('data.monthly_trend.0.total', 195_000)
            ->assertJsonPath('meta.from', '2026-10-17')
            ->assertJsonPath('meta.to', '2026-10-18');
    }

    public function test_it_returns_zeroes_for_an_empty_period(): void
    {
        $this->getJson($this->url('2026-10-01', '2026-10-02'))
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 0)
            ->assertJsonPath('data.summary.total', 0)
            ->assertJsonPath('data.summary.by_method.cash', 0)
            ->assertJsonCount(0, 'data.daily_trend')
            ->assertJsonCount(0, 'data.monthly_trend');
    }

    public function test_it_excludes_other_stores(): void
    {
        $otherStoreId = (string) Str::uuid();
        $this->createTransaction(
            '2026-10-17 09:00:00',
            100_000,
            0,
            100_000,
            100_000,
            ['cash' => 100_000],
            [],
            'completed',
            false,
            $otherStoreId,
        );

        $this->getJson($this->url('2026-10-17', '2026-10-17'))
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 0)
            ->assertJsonPath('data.summary.total', 0);
    }

    public function test_it_validates_period_parameters(): void
    {
        $this->getJson('/api/reports/summary')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id', 'from', 'to']);

        $this->getJson($this->url('2026-10-18', '2026-10-17'))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['to']);

        $this->getJson('/api/reports/summary?'.http_build_query([
            'store_id' => 'bukan-uuid',
            'from' => 'bukan-tanggal',
            'to' => '2026-10-18',
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id', 'from']);
    }

    public function test_it_rejects_a_report_range_longer_than_one_year(): void
    {
        $this->getJson($this->url('2026-01-01', '2027-01-02'))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['to']);

        // Tepat 366 hari (selisih 365 hari) masih diterima.
        $this->getJson($this->url('2026-01-01', '2027-01-01'))
            ->assertOk();
    }

    public function test_it_uses_store_timezone_boundaries_and_daily_grouping(): void
    {
        Store::factory()->create([
            'id' => $this->storeId,
            'timezone' => 'Asia/Jakarta',
        ]);

        $coffee = $this->createProduct('Kopi Susu', 18_000);

        // 18:30 UTC = 19 Oktober 01:30 WIB.
        $this->createTransaction('2026-10-18 18:30:00', 36_000, 0, 36_000, 36_000, ['qris' => 36_000], [
            [$coffee, 2, 18_000, 0, 36_000],
        ]);
        // 16:30 UTC = 18 Oktober 23:30 WIB.
        $this->createTransaction('2026-10-18 16:30:00', 18_000, 0, 18_000, 18_000, ['cash' => 18_000], [
            [$coffee, 1, 18_000, 0, 18_000],
        ]);

        $this->getJson($this->url('2026-10-18', '2026-10-18'))
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 1)
            ->assertJsonPath('data.summary.total', 18_000)
            ->assertJsonPath('data.summary.by_method.cash', 18_000)
            ->assertJsonPath('data.summary.by_method.qris', 0)
            ->assertJsonPath('data.daily_trend.0.date', '2026-10-18')
            ->assertJsonPath('data.daily_trend.0.total', 18_000);

        $this->getJson($this->url('2026-10-19', '2026-10-19'))
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 1)
            ->assertJsonPath('data.summary.total', 36_000)
            ->assertJsonPath('data.summary.by_method.qris', 36_000)
            ->assertJsonPath('data.daily_trend.0.date', '2026-10-19');

        $this->getJson('/api/reports/top-products?'.http_build_query([
            'store_id' => $this->storeId,
            'from' => '2026-10-18',
            'to' => '2026-10-19',
        ]))
            ->assertOk()
            ->assertJsonPath('data.0.product_id', $coffee->id)
            ->assertJsonPath('data.0.qty_sold', 3)
            ->assertJsonPath('data.0.net_sales', 54_000);
    }

    public function test_it_excludes_soft_deleted_and_open_transactions_like_history(): void
    {
        $deleted = $this->createTransaction('2026-10-17 09:00:00', 50_000, 0, 50_000, 50_000, ['cash' => 50_000], []);
        $deleted->delete();
        $this->createTransaction('2026-10-17 10:00:00', 40_000, 0, 40_000, 0, [], [], 'open');
        $this->createTransaction('2026-10-17 11:00:00', 30_000, 0, 30_000, 30_000, ['cash' => 30_000], []);

        $this->getJson($this->url('2026-10-17', '2026-10-17'))
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 1)
            ->assertJsonPath('data.summary.total', 30_000)
            ->assertJsonPath('data.summary.cash_in', 30_000);
    }

    public function test_it_counts_synced_offline_transactions_and_matches_history_totals(): void
    {
        Store::factory()->create([
            'id' => $this->storeId,
            'timezone' => 'Asia/Jakarta',
        ]);

        $coffee = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 10,
        ]);

        // 18:30 UTC = 19 Oktober 01:30 WIB → masuk laporan tanggal 19 lokal toko.
        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'occurred_at' => '2026-10-18T18:30:00Z',
                'items' => [['product_id' => $coffee->id, 'qty' => 2]],
                'payments' => [['method' => 'qris', 'amount' => 36_000]],
            ]],
        ])
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        // Transaksi void & open pada hari yang sama tidak boleh ikut dihitung.
        $this->createTransaction('2026-10-19 04:00:00', 50_000, 0, 50_000, 50_000, ['cash' => 50_000], [
            [$coffee, 1, 18_000, 0, 18_000],
        ], 'voided');
        $this->createTransaction('2026-10-19 05:00:00', 40_000, 0, 40_000, 0, [], [], 'open');

        $report = $this->getJson($this->url('2026-10-19', '2026-10-19'))
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 1)
            ->assertJsonPath('data.summary.total', 36_000)
            ->assertJsonPath('data.summary.cash_in', 36_000)
            ->assertJsonPath('data.summary.by_method.qris', 36_000)
            ->assertJsonPath('data.summary.by_method.cash', 0);

        $history = $this->getJson('/api/transactions?'.http_build_query([
            'store_id' => $this->storeId,
            'data_mode' => 'real',
            'from' => '2026-10-19',
            'to' => '2026-10-19',
        ]))
            ->assertOk()
            ->assertJsonPath('meta.status_counts.completed', 1);

        $this->assertEquals(
            (float) $history->json('meta.summary.completed_revenue'),
            (float) $report->json('data.summary.total'),
        );

        // Tanggal UTC (18 Okt) tidak boleh ikut memuat transaksi yang di lokal toko jatuh 19 Okt.
        $this->getJson($this->url('2026-10-18', '2026-10-18'))
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 0);
    }

    private function url(string $from, string $to): string
    {
        return '/api/reports/summary?'.http_build_query([
            'store_id' => $this->storeId,
            'from' => $from,
            'to' => $to,
        ]);
    }

    private function createProduct(string $name, int $price): Product
    {
        return Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => $name,
            'price' => $price,
        ]);
    }

    /**
     * @param  array<string, int>  $payments
     * @param  array<int, array{0: Product, 1: int, 2: int, 3: int, 4: int}>  $items
     */
    private function createTransaction(
        string $occurredAt,
        int $subtotal,
        int $discount,
        int $total,
        int $paid,
        array $payments,
        array $items,
        string $status = 'completed',
        bool $isSample = false,
        ?string $storeId = null,
    ): Transaction {
        $transaction = Transaction::factory()->create([
            'store_id' => $storeId ?? $this->storeId,
            'occurred_at' => Carbon::parse($occurredAt),
            'subtotal' => $subtotal,
            'discount_total' => $discount,
            'total' => $total,
            'paid_total' => $paid,
            'status' => $status,
            'is_sample' => $isSample,
        ]);

        foreach ($payments as $method => $amount) {
            Payment::factory()->create([
                'transaction_id' => $transaction->id,
                'method' => $method,
                'amount' => $amount,
            ]);
        }

        foreach ($items as [$product, $qty, $unitPrice, $itemDiscount, $net]) {
            TransactionItem::factory()->create([
                'transaction_id' => $transaction->id,
                'product_id' => $product->id,
                'product_name' => $product->name,
                'sku' => $product->sku,
                'qty' => $qty,
                'unit_price' => $unitPrice,
                'gross_amount' => $qty * $unitPrice,
                'discount_amount' => $itemDiscount,
                'subtotal' => $net,
            ]);
        }

        return $transaction;
    }
}

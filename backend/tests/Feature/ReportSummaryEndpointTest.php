<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Product;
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

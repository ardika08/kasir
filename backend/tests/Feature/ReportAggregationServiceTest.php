<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Product;
use App\Models\ReportDailySummary;
use App\Models\ReportProductSummary;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Services\Reports\ReportAggregationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReportAggregationServiceTest extends TestCase
{
    use RefreshDatabase;

    private ReportAggregationService $reports;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->reports = $this->app->make(ReportAggregationService::class);
        $this->storeId = (string) Str::uuid();
    }

    public function test_it_rebuilds_daily_and_product_summaries_for_a_period(): void
    {
        $coffee = $this->createProduct('Kopi Susu', 18_000);
        $rice = $this->createProduct('Nasi Goreng', 25_000);

        $this->createTransaction('2026-10-17 09:00:00', 100_000, 0, 100_000, 100_000, [
            'cash' => 100_000,
        ], [
            ['product' => $coffee, 'qty' => 2, 'unit_price' => 50_000, 'discount' => 0, 'net' => 100_000],
        ]);

        $this->createTransaction('2026-10-17 15:00:00', 50_000, 5_000, 45_000, 45_000, [
            'qris' => 45_000,
        ], [
            ['product' => $rice, 'qty' => 1, 'unit_price' => 50_000, 'discount' => 5_000, 'net' => 45_000],
        ]);

        $this->createTransaction('2026-10-18 11:00:00', 50_000, 0, 50_000, 50_000, [
            'cash' => 30_000,
            'transfer' => 20_000,
        ], [
            ['product' => $coffee, 'qty' => 1, 'unit_price' => 50_000, 'discount' => 0, 'net' => 50_000],
        ]);

        // Tidak boleh dihitung: voided, data contoh, dan toko lain.
        $this->createTransaction('2026-10-17 12:00:00', 80_000, 0, 80_000, 80_000, ['cash' => 80_000], [], 'voided');
        $this->createTransaction('2026-10-17 13:00:00', 90_000, 0, 90_000, 90_000, ['cash' => 90_000], [], 'completed', true);
        $this->createTransaction('2026-10-17 14:00:00', 70_000, 0, 70_000, 70_000, ['cash' => 70_000], [], 'completed', false, (string) Str::uuid());

        $this->reports->rebuild(
            $this->storeId,
            Carbon::parse('2026-10-17'),
            Carbon::parse('2026-10-18'),
        );

        $daily = ReportDailySummary::query()
            ->where('store_id', $this->storeId)
            ->orderBy('summary_date')
            ->get();

        $this->assertCount(2, $daily);
        $this->assertSame('2026-10-17', $daily[0]->summary_date->toDateString());
        $this->assertSame(2, $daily[0]->transactions_count);
        $this->assertSame(3, $daily[0]->items_sold);
        $this->assertSame('150000.00', $daily[0]->subtotal);
        $this->assertSame('5000.00', $daily[0]->discount_total);
        $this->assertSame('145000.00', $daily[0]->total);
        $this->assertSame('145000.00', $daily[0]->cash_in);
        $this->assertSame('100000.00', $daily[0]->cash_total);
        $this->assertSame('45000.00', $daily[0]->qris_total);
        $this->assertSame('0.00', $daily[0]->transfer_total);

        $this->assertSame('2026-10-18', $daily[1]->summary_date->toDateString());
        $this->assertSame(1, $daily[1]->transactions_count);
        $this->assertSame('50000.00', $daily[1]->total);
        $this->assertSame('30000.00', $daily[1]->cash_total);
        $this->assertSame('20000.00', $daily[1]->transfer_total);

        $products = ReportProductSummary::query()
            ->where('store_id', $this->storeId)
            ->orderBy('summary_date')
            ->orderByDesc('qty_sold')
            ->get();

        $this->assertCount(3, $products);
        $coffeeRows = $products->where('product_id', $coffee->id);
        $this->assertSame(3, (int) $coffeeRows->sum('qty_sold'));
        $this->assertSame('150000.00', number_format((float) $coffeeRows->sum('net_sales'), 2, '.', ''));

        $this->assertDatabaseCount('report_daily_summaries', 2);
        $this->assertDatabaseCount('report_product_summaries', 3);
    }

    public function test_it_summarizes_and_builds_trends_and_top_products(): void
    {
        $coffee = $this->createProduct('Kopi Susu', 18_000);
        $rice = $this->createProduct('Nasi Goreng', 25_000);

        $this->createTransaction('2026-10-17 09:00:00', 100_000, 0, 100_000, 100_000, ['cash' => 100_000], [
            ['product' => $coffee, 'qty' => 2, 'unit_price' => 50_000, 'discount' => 0, 'net' => 100_000],
        ]);
        $this->createTransaction('2026-10-17 15:00:00', 50_000, 5_000, 45_000, 45_000, ['qris' => 45_000], [
            ['product' => $rice, 'qty' => 1, 'unit_price' => 50_000, 'discount' => 5_000, 'net' => 45_000],
        ]);
        $this->createTransaction('2026-10-18 11:00:00', 50_000, 0, 50_000, 50_000, ['cash' => 30_000, 'transfer' => 20_000], [
            ['product' => $coffee, 'qty' => 1, 'unit_price' => 50_000, 'discount' => 0, 'net' => 50_000],
        ]);

        $from = Carbon::parse('2026-10-17');
        $to = Carbon::parse('2026-10-18');

        $this->reports->rebuild($this->storeId, $from, $to);

        $summary = $this->reports->periodSummary($this->storeId, $from, $to);
        $this->assertSame(3, $summary['transactions_count']);
        $this->assertSame(4, $summary['items_sold']);
        $this->assertSame(200_000.0, $summary['subtotal']);
        $this->assertSame(5_000.0, $summary['discount_total']);
        $this->assertSame(195_000.0, $summary['total']);
        $this->assertSame(195_000.0, $summary['cash_in']);
        $this->assertSame(130_000.0, $summary['by_method']['cash']);
        $this->assertSame(45_000.0, $summary['by_method']['qris']);
        $this->assertSame(20_000.0, $summary['by_method']['transfer']);
        $this->assertSame(0.0, $summary['by_method']['card']);

        $daily = $this->reports->dailyTrend($this->storeId, $from, $to);
        $this->assertCount(2, $daily);
        $this->assertSame('2026-10-17', $daily[0]['date']);
        $this->assertSame(145_000.0, $daily[0]['total']);
        $this->assertSame(2, $daily[0]['transactions_count']);

        $monthly = $this->reports->monthlyTrend($this->storeId, $from, $to);
        $this->assertCount(1, $monthly);
        $this->assertSame('2026-10', $monthly[0]['period']);
        $this->assertSame(195_000.0, $monthly[0]['total']);

        $top = $this->reports->topProducts($this->storeId, $from, $to);
        $this->assertCount(2, $top);
        $this->assertSame($coffee->id, $top[0]['product_id']);
        $this->assertSame(3, $top[0]['qty_sold']);
        $this->assertSame(150_000.0, $top[0]['net_sales']);
        $this->assertSame($rice->id, $top[1]['product_id']);

        $limited = $this->reports->topProducts($this->storeId, $from, $to, 1);
        $this->assertCount(1, $limited);
        $this->assertSame(3, $limited[0]['qty_sold']);
    }

    public function test_rebuild_is_idempotent_for_the_same_period(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $this->createTransaction('2026-10-18 10:00:00', 18_000, 0, 18_000, 18_000, ['cash' => 18_000], [
            ['product' => $product, 'qty' => 1, 'unit_price' => 18_000, 'discount' => 0, 'net' => 18_000],
        ]);

        $from = Carbon::parse('2026-10-18');
        $to = Carbon::parse('2026-10-18');

        $this->reports->rebuild($this->storeId, $from, $to);
        $this->reports->rebuild($this->storeId, $from, $to);

        $this->assertDatabaseCount('report_daily_summaries', 1);
        $this->assertDatabaseCount('report_product_summaries', 1);
        $this->assertSame('18000.00', ReportDailySummary::firstOrFail()->total);
        $this->assertSame(1, ReportProductSummary::firstOrFail()->qty_sold);
    }

    public function test_empty_period_returns_zeroes(): void
    {
        $from = Carbon::parse('2026-10-01');
        $to = Carbon::parse('2026-10-02');

        $this->reports->rebuild($this->storeId, $from, $to);

        $summary = $this->reports->periodSummary($this->storeId, $from, $to);

        $this->assertSame(0, $summary['transactions_count']);
        $this->assertSame(0.0, $summary['total']);
        $this->assertSame([], $this->reports->dailyTrend($this->storeId, $from, $to)->all());
        $this->assertCount(0, $this->reports->topProducts($this->storeId, $from, $to));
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
     * @param  array<int, array{product: Product, qty: int, unit_price: int, discount: int, net: int}>  $items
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

        foreach ($items as $item) {
            $gross = $item['qty'] * $item['unit_price'];
            TransactionItem::factory()->create([
                'transaction_id' => $transaction->id,
                'product_id' => $item['product']->id,
                'product_name' => $item['product']->name,
                'sku' => $item['product']->sku,
                'unit_name' => 'pcs',
                'qty' => $item['qty'],
                'unit_price' => $item['unit_price'],
                'gross_amount' => $gross,
                'discount_amount' => $item['discount'],
                'subtotal' => $item['net'],
            ]);
        }

        return $transaction;
    }
}

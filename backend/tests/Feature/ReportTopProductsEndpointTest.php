<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReportTopProductsEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = (string) Str::uuid();
        $this->authenticate($this->storeId);
    }

    public function test_it_returns_top_products_sorted_by_quantity(): void
    {
        $coffee = $this->createProduct('Kopi Susu', 18_000);
        $rice = $this->createProduct('Nasi Goreng', 25_000);

        $this->createTransaction('2026-10-17 09:00:00', 100_000, 0, 100_000, 100_000, ['cash' => 100_000], [
            [$coffee, 2, 50_000, 0, 100_000],
        ]);
        $this->createTransaction('2026-10-17 15:00:00', 50_000, 5_000, 45_000, 45_000, ['qris' => 45_000], [
            [$rice, 1, 50_000, 5_000, 45_000],
        ]);
        $this->createTransaction('2026-10-18 11:00:00', 50_000, 0, 50_000, 50_000, ['cash' => 50_000], [
            [$coffee, 1, 50_000, 0, 50_000],
        ]);

        // Tidak boleh masuk: data contoh dan transaksi void.
        $this->createTransaction('2026-10-17 12:00:00', 180_000, 0, 180_000, 180_000, ['cash' => 180_000], [
            [$rice, 10, 18_000, 0, 180_000],
        ], 'voided');
        $this->createTransaction('2026-10-17 13:00:00', 90_000, 0, 90_000, 90_000, ['cash' => 90_000], [
            [$rice, 5, 18_000, 0, 90_000],
        ], 'completed', true);

        $response = $this->getJson($this->url('2026-10-17', '2026-10-18'));

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.product_id', $coffee->id)
            ->assertJsonPath('data.0.product_name', 'Kopi Susu')
            ->assertJsonPath('data.0.qty_sold', 3)
            ->assertJsonPath('data.0.net_sales', 150_000)
            ->assertJsonPath('data.1.product_id', $rice->id)
            ->assertJsonPath('data.1.qty_sold', 1)
            ->assertJsonPath('meta.count', 2)
            ->assertJsonPath('meta.limit', 10);
    }

    public function test_it_limits_the_number_of_products(): void
    {
        $coffee = $this->createProduct('Kopi Susu', 18_000);
        $rice = $this->createProduct('Nasi Goreng', 25_000);

        $this->createTransaction('2026-10-18 09:00:00', 80_000, 0, 80_000, 80_000, ['cash' => 80_000], [
            [$coffee, 3, 10_000, 0, 30_000],
            [$rice, 2, 25_000, 0, 50_000],
        ]);

        $this->getJson($this->url('2026-10-18', '2026-10-18', ['limit' => 1]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.product_id', $coffee->id)
            ->assertJsonPath('meta.limit', 1);
    }

    public function test_it_returns_empty_data_for_a_period_without_sales(): void
    {
        $this->getJson($this->url('2026-09-01', '2026-09-30'))
            ->assertOk()
            ->assertJsonCount(0, 'data')
            ->assertJsonPath('meta.count', 0);
    }

    public function test_it_excludes_other_stores(): void
    {
        $product = $this->createProduct('Kopi Susu', 18_000);
        $otherStoreId = (string) Str::uuid();

        $this->createTransaction(
            '2026-10-18 09:00:00',
            90_000,
            0,
            90_000,
            90_000,
            ['cash' => 90_000],
            [[$product, 5, 18_000, 0, 90_000]],
            'completed',
            false,
            $otherStoreId,
        );

        $this->getJson($this->url('2026-10-17', '2026-10-18'))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_it_falls_back_to_the_product_master_unit_when_the_item_unit_is_missing(): void
    {
        $unit = Unit::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kilogram',
            'abbreviation' => 'kg',
        ]);
        $product = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Beras',
            'price' => 12_000,
            'unit_id' => $unit->id,
        ]);

        $this->createTransaction(
            '2026-10-18 09:00:00',
            60_000,
            0,
            60_000,
            60_000,
            ['cash' => 60_000],
            [[$product, 5, 12_000, 0, 60_000]],
            'completed',
            false,
            null,
            null,
        );

        $this->getJson($this->url('2026-10-18', '2026-10-18'))
            ->assertOk()
            ->assertJsonPath('data.0.product_id', $product->id)
            ->assertJsonPath('data.0.unit_name', 'kg')
            ->assertJsonPath('data.0.qty_sold', 5);
    }

    public function test_it_reports_totals_for_all_products_and_can_sort_by_net_sales(): void
    {
        $cheap = $this->createProduct('Permen', 1_000);
        $expensive = $this->createProduct('Madu', 100_000);
        $items = [[$cheap, 20, 1_000, 0, 20_000], [$expensive, 1, 100_000, 0, 100_000]];

        for ($index = 0; $index < 9; $index++) {
            $extra = $this->createProduct('Produk '.$index, 2_000);
            $items[] = [$extra, 1, 2_000, 0, 2_000];
        }

        $this->createTransaction('2026-10-18 09:00:00', 138_000, 0, 138_000, 138_000, ['cash' => 138_000], $items);

        $default = $this->getJson($this->url('2026-10-18', '2026-10-18'))
            ->assertOk()
            ->assertJsonCount(10, 'data')
            ->assertJsonPath('meta.count', 10)
            ->assertJsonPath('meta.totals.count', 11)
            ->assertJsonPath('meta.totals.net_sales', 138_000);

        $default->assertJsonPath('data.0.product_id', $cheap->id);

        $byValue = $this->getJson($this->url('2026-10-18', '2026-10-18', ['sort' => 'net_sales']))
            ->assertOk()
            ->assertJsonPath('data.0.product_id', $expensive->id)
            ->assertJsonPath('data.0.net_sales', 100_000)
            ->assertJsonPath('meta.sort', 'net_sales');

        $this->getJson($this->url('2026-10-18', '2026-10-18', ['sort' => 'acak']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['sort']);
    }

    public function test_it_validates_period_and_limit(): void
    {
        $this->getJson('/api/reports/top-products')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id', 'from', 'to']);

        $this->getJson($this->url('2026-10-18', '2026-10-17'))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['to']);

        $this->getJson($this->url('2026-10-17', '2026-10-18', ['limit' => 51]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['limit']);
    }

    /**
     * @param  array<string, string|int>  $params
     */
    private function url(string $from, string $to, array $params = []): string
    {
        return '/api/reports/top-products?'.http_build_query([
            'store_id' => $this->storeId,
            'from' => $from,
            'to' => $to,
            ...$params,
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
        ?string $unitName = 'pcs',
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
                'unit_name' => $unitName,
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

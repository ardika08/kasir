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

class ReportExportEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = (string) Str::uuid();
        $this->authenticate($this->storeId);
    }

    public function test_it_exports_a_csv_for_the_selected_period(): void
    {
        $coffee = $this->createProduct('Kopi, Susu', 18_000);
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

        // Data contoh tidak boleh muncul di berkas.
        $this->createTransaction('2026-10-17 13:00:00', 999_000, 0, 999_000, 999_000, ['cash' => 999_000], [
            [$rice, 10, 99_900, 0, 999_000],
        ], 'completed', true);

        $response = $this->get($this->url('2026-10-17', '2026-10-18'));

        $response->assertOk();
        $this->assertStringContainsString('text/csv', $response->headers->get('content-type'));
        $this->assertStringContainsString(
            'kasirpro-laporan-2026-10-17_2026-10-18.csv',
            $response->headers->get('content-disposition'),
        );

        $content = $response->getContent();

        $this->assertStringStartsWith("\u{FEFF}", $content);
        $this->assertStringContainsString('Laporan Penjualan KasirPro', $content);
        $this->assertStringContainsString('Periode,2026-10-17 s.d. 2026-10-18', $content);
        $this->assertStringContainsString('Transaksi,3', $content);
        $this->assertStringContainsString('Omzet,195000', $content);
        $this->assertStringContainsString('Uang Masuk,195000', $content);
        $this->assertStringContainsString('Tunai,130000', $content);
        $this->assertStringContainsString('QRIS,45000', $content);
        $this->assertStringContainsString('Transfer,20000', $content);
        $this->assertStringContainsString('2026-10-17,2,145000', $content);
        $this->assertStringContainsString('2026-10,3,195000', $content);
        $this->assertStringContainsString('1,"Kopi, Susu",3,pcs,150000', $content);
        $this->assertStringNotContainsString('999000', $content);
    }

    public function test_it_exports_an_empty_period(): void
    {
        $response = $this->get($this->url('2026-09-01', '2026-09-30'));

        $response->assertOk();
        $content = $response->getContent();

        $this->assertStringContainsString('Transaksi,0', $content);
        $this->assertStringContainsString('Omzet,0', $content);
        $this->assertStringContainsString('Tren Harian', $content);
        $this->assertStringContainsString('Tren Bulanan', $content);
        $this->assertStringContainsString('kasirpro-laporan-2026-09-01_2026-09-30.csv', $response->headers->get('content-disposition'));
    }

    public function test_single_day_export_uses_a_short_filename(): void
    {
        $this->get($this->url('2026-10-18', '2026-10-18'))
            ->assertOk()
            ->assertHeader('content-disposition', 'attachment; filename="kasirpro-laporan-2026-10-18.csv"');
    }

    public function test_it_validates_export_parameters(): void
    {
        $this->getJson('/api/reports/export')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id', 'from', 'to']);

        $this->getJson($this->url('2026-10-18', '2026-10-17'))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['to']);
    }

    private function url(string $from, string $to): string
    {
        return '/api/reports/export?'.http_build_query([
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
    ): Transaction {
        $transaction = Transaction::factory()->create([
            'store_id' => $this->storeId,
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
                'unit_name' => 'pcs',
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

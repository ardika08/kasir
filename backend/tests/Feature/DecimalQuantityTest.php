<?php

namespace Tests\Feature;

use App\Models\OpenBill;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\Unit;
use App\Services\Reports\ReportAggregationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class DecimalQuantityTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = Store::factory()->create()->id;
        $this->authenticate($this->storeId);
    }

    public function test_checkout_accepts_decimal_kg_and_decrements_stock_by_fraction(): void
    {
        $egg = $this->productWithUnit('Telur', 'kg', 26_000, 24);

        $response = $this->postJson('/api/transactions', [
            'store_id' => $this->storeId,
            'items' => [[
                'product_id' => $egg->id,
                'qty' => 0.5,
                'unit_name' => 'kg',
            ]],
            'payments' => [['method' => 'cash', 'amount' => 13_000]],
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.items.0.qty', 0.5)
            ->assertJsonPath('data.total', 13_000);

        $this->assertSame(23.5, $egg->fresh()->stock);

        $movement = StockMovement::firstOrFail();
        $this->assertSame(-0.5, $movement->quantity);
        $this->assertSame(24, $movement->stock_before);
        $this->assertSame(23.5, $movement->stock_after);

        $this->getJson("/api/products/{$egg->id}?store_id={$this->storeId}")
            ->assertOk()
            ->assertJsonPath('data.stock', 23.5);
    }

    public function test_checkout_rounds_rupiah_like_frontend(): void
    {
        $product = $this->productWithUnit('Bumbu', 'kg', 12_345, 10);

        $this->postJson('/api/transactions', [
            'store_id' => $this->storeId,
            'items' => [['product_id' => $product->id, 'qty' => 0.5]],
            'payments' => [['method' => 'cash', 'amount' => 6_173]],
        ])
            ->assertCreated()
            ->assertJsonPath('data.subtotal', 6_173)
            ->assertJsonPath('data.total', 6_173);
    }

    public function test_checkout_rejects_fractional_quantity_for_whole_units(): void
    {
        $piece = $this->productWithUnit('Kopi', 'pcs', 18_000, 10);
        $bulk = $this->productWithUnit('Kopi Kiloan', null, 18_000, 10);

        $this->postJson('/api/transactions', [
            'store_id' => $this->storeId,
            'items' => [['product_id' => $piece->id, 'qty' => 1.5]],
            'payments' => [['method' => 'cash', 'amount' => 27_000]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.qty']);

        $this->postJson('/api/transactions', [
            'store_id' => $this->storeId,
            'items' => [['product_id' => $bulk->id, 'qty' => 1.5]],
            'payments' => [['method' => 'cash', 'amount' => 27_000]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.qty']);

        $this->assertSame(10, $piece->fresh()->stock);
        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_checkout_rejects_more_than_three_decimal_places(): void
    {
        $product = $this->productWithUnit('Telur', 'kg', 26_000, 24);

        $this->postJson('/api/transactions', [
            'store_id' => $this->storeId,
            'items' => [['product_id' => $product->id, 'qty' => 0.1234]],
            'payments' => [['method' => 'cash', 'amount' => 3_210]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.qty']);
    }

    public function test_sync_push_accepts_decimal_qty_and_rejects_fraction_for_pcs(): void
    {
        $egg = $this->productWithUnit('Telur', 'kg', 26_000, 24);
        $coffee = $this->productWithUnit('Kopi', 'pcs', 18_000, 10);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $egg->id, 'qty' => 0.5, 'unit_name' => 'kg']],
                'payments' => [['method' => 'cash', 'amount' => 13_000]],
            ]],
        ])
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        $this->assertSame(23.5, $egg->fresh()->stock);
        $this->assertSame(0.5, TransactionItem::firstOrFail()->qty);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $coffee->id, 'qty' => 1.5]],
                'payments' => [['method' => 'cash', 'amount' => 27_000]],
            ]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['transactions.0.items.0.qty']);

        $this->assertSame(10, $coffee->fresh()->stock);
        $this->assertDatabaseCount('transactions', 1);
    }

    public function test_open_bill_supports_decimal_qty_and_completion_decrements_stock(): void
    {
        $egg = $this->productWithUnit('Telur', 'kg', 26_000, 24);

        $billId = $this->postJson('/api/open-bills', [
            'store_id' => $this->storeId,
            'customer_name' => 'Bu Sari',
            'items' => [['product_id' => $egg->id, 'qty' => 0.5, 'unit_name' => 'kg']],
        ])
            ->assertCreated()
            ->assertJsonPath('data.items.0.qty', 0.5)
            ->assertJsonPath('data.total', 13_000)
            ->json('data.id');

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'store_id' => $this->storeId,
            'payments' => [['method' => 'cash', 'amount' => 13_000]],
        ])
            ->assertCreated()
            ->assertJsonPath('data.items.0.qty', 0.5);

        $this->assertSame(23.5, $egg->fresh()->stock);
        $this->assertSame(0.5, TransactionItem::firstOrFail()->qty);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'open_bills' => [[
                'id' => (string) Str::uuid(),
                'items' => [['product_id' => $egg->id, 'qty' => 0.25, 'unit_name' => 'kg']],
            ]],
        ])
            ->assertOk()
            ->assertJsonPath('data.open_bills.0.status', 'created');

        $this->assertSame(0.25, OpenBill::query()->where('status', 'open')->firstOrFail()->items()->firstOrFail()->qty);
    }

    public function test_stock_movement_and_sync_product_accept_decimal_stock(): void
    {
        $egg = $this->productWithUnit('Telur', 'kg', 26_000, 24);
        $coffee = $this->productWithUnit('Kopi', 'pcs', 18_000, 10);

        $this->postJson("/api/products/{$egg->id}/stock-movements", [
            'store_id' => $this->storeId,
            'type' => 'restock',
            'quantity' => 0.5,
        ])
            ->assertCreated()
            ->assertJsonPath('data.quantity', 0.5)
            ->assertJsonPath('product.stock', 24.5);

        $this->postJson("/api/products/{$coffee->id}/stock-movements", [
            'store_id' => $this->storeId,
            'type' => 'restock',
            'quantity' => 0.5,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);

        $newProductId = (string) Str::uuid();
        $kgUnitId = Unit::query()
            ->where('store_id', $this->storeId)
            ->where('abbreviation', 'kg')
            ->value('id');

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'products' => [[
                'id' => $newProductId,
                'name' => 'Gula Pasir',
                'unit_id' => $kgUnitId,
                'price' => 16_000,
                'stock' => 3.25,
            ]],
            'stock_movements' => [[
                'id' => (string) Str::uuid(),
                'product_id' => $newProductId,
                'type' => 'restock',
                'quantity' => 0.75,
            ]],
        ])
            ->assertOk()
            ->assertJsonPath('data.products.0.status', 'created')
            ->assertJsonPath('data.stock_movements.0.status', 'created');

        $this->assertSame(4, Product::findOrFail($newProductId)->stock);
    }

    public function test_reports_sum_and_export_decimal_quantities(): void
    {
        $egg = $this->productWithUnit('Telur', 'kg', 26_000, 24);

        $this->postJson('/api/transactions', [
            'store_id' => $this->storeId,
            'occurred_at' => '2026-10-17 09:00:00',
            'items' => [['product_id' => $egg->id, 'qty' => 0.5, 'unit_name' => 'kg']],
            'payments' => [['method' => 'cash', 'amount' => 13_000]],
        ])->assertCreated();

        $this->postJson('/api/transactions', [
            'store_id' => $this->storeId,
            'occurred_at' => '2026-10-17 10:00:00',
            'items' => [['product_id' => $egg->id, 'qty' => 0.25, 'unit_name' => 'kg']],
            'payments' => [['method' => 'cash', 'amount' => 6_500]],
        ])->assertCreated();

        $reports = $this->app->make(ReportAggregationService::class);
        $reports->rebuild($this->storeId, Carbon::parse('2026-10-17'), Carbon::parse('2026-10-17'));

        $summary = $reports->periodSummary($this->storeId, Carbon::parse('2026-10-17'), Carbon::parse('2026-10-17'));
        $this->assertSame(0.75, $summary['items_sold']);

        $top = $reports->topProducts($this->storeId, Carbon::parse('2026-10-17'), Carbon::parse('2026-10-17'));
        $this->assertSame(0.75, $top[0]['qty_sold']);
        $this->assertSame(19_500.0, $top[0]['net_sales']);

        $csv = $this->get('/api/reports/export?store_id='.$this->storeId.'&from=2026-10-17&to=2026-10-17')
            ->assertOk()
            ->getContent();

        $this->assertStringContainsString('Item Terjual,0.75', $csv);
        $this->assertStringContainsString('1,Telur,0.75,kg,19500', $csv);
    }

    private function productWithUnit(string $name, ?string $unitAbbreviation, int $price, float $stock): Product
    {
        $unitId = null;

        if ($unitAbbreviation !== null) {
            $unitId = Unit::query()
                ->where('store_id', $this->storeId)
                ->where('abbreviation', $unitAbbreviation)
                ->value('id');

            if ($unitId === null) {
                $unitId = Unit::create([
                    'id' => (string) Str::uuid(),
                    'store_id' => $this->storeId,
                    'name' => $unitAbbreviation,
                    'abbreviation' => $unitAbbreviation,
                    'is_default' => false,
                ])->id;
            }
        }

        return Product::factory()->create([
            'store_id' => $this->storeId,
            'unit_id' => $unitId,
            'name' => $name,
            'price' => $price,
            'stock' => $stock,
        ]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\ReportDailySummary;
use App\Models\ReportProductSummary;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ReportSummarySchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_report_summary_tables_have_required_columns(): void
    {
        $dailyColumns = [
            'id',
            'store_id',
            'summary_date',
            'transactions_count',
            'items_sold',
            'subtotal',
            'discount_total',
            'total',
            'cash_in',
            'cash_total',
            'qris_total',
            'transfer_total',
            'card_total',
            'created_at',
            'updated_at',
        ];

        foreach ($dailyColumns as $column) {
            $this->assertTrue(
                Schema::hasColumn('report_daily_summaries', $column),
                "Kolom {$column} tidak ada.",
            );
        }

        $productColumns = [
            'id',
            'store_id',
            'product_id',
            'summary_date',
            'product_name',
            'sku',
            'unit_name',
            'qty_sold',
            'gross_sales',
            'discount_total',
            'net_sales',
            'created_at',
            'updated_at',
        ];

        foreach ($productColumns as $column) {
            $this->assertTrue(
                Schema::hasColumn('report_product_summaries', $column),
                "Kolom {$column} tidak ada.",
            );
        }
    }

    public function test_report_summary_indexes_support_period_and_ranking_queries(): void
    {
        $dailyIndexes = collect(Schema::getIndexes('report_daily_summaries'));
        $this->assertTrue($dailyIndexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'summary_date'],
        ));

        $productIndexes = collect(Schema::getIndexes('report_product_summaries'));
        $this->assertTrue($productIndexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['store_id', 'product_id', 'summary_date'],
        ));

        $this->assertTrue($productIndexes->contains(
            fn (array $index) => $index['columns'] === ['store_id', 'summary_date', 'qty_sold'],
        ));
    }

    public function test_report_summary_models_cast_values_and_link_products(): void
    {
        $product = Product::factory()->create();

        $daily = ReportDailySummary::factory()->create([
            'transactions_count' => 12,
            'total' => 750_000,
        ]);
        $productSummary = ReportProductSummary::factory()->create([
            'product_id' => $product->id,
            'qty_sold' => 9,
            'net_sales' => 180_000,
        ]);

        $this->assertSame(36, strlen($daily->id));
        $this->assertSame(12, $daily->transactions_count);
        $this->assertSame('750000.00', $daily->total);
        $this->assertTrue($daily->summary_date->isToday());

        $this->assertSame(9, $productSummary->qty_sold);
        $this->assertSame('180000.00', $productSummary->net_sales);
        $this->assertTrue($productSummary->product->is($product));
    }
}

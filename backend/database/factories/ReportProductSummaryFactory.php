<?php

namespace Database\Factories;

use App\Models\ReportProductSummary;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ReportProductSummary>
 */
class ReportProductSummaryFactory extends Factory
{
    protected $model = ReportProductSummary::class;

    public function definition(): array
    {
        $gross = fake()->numberBetween(20_000, 500_000);
        $discount = fake()->numberBetween(0, (int) ($gross * 0.1));

        return [
            'store_id' => (string) Str::uuid(),
            'product_id' => null,
            'summary_date' => today()->toDateString(),
            'product_name' => Str::title(fake()->words(3, true)),
            'sku' => strtoupper(fake()->bothify('SKU-####')),
            'unit_name' => 'pcs',
            'qty_sold' => fake()->numberBetween(1, 60),
            'gross_sales' => $gross,
            'discount_total' => $discount,
            'net_sales' => $gross - $discount,
        ];
    }
}

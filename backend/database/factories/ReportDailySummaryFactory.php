<?php

namespace Database\Factories;

use App\Models\ReportDailySummary;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ReportDailySummary>
 */
class ReportDailySummaryFactory extends Factory
{
    protected $model = ReportDailySummary::class;

    public function definition(): array
    {
        $subtotal = fake()->numberBetween(200_000, 2_000_000);
        $discount = fake()->numberBetween(0, (int) ($subtotal * 0.1));
        $total = $subtotal - $discount;
        $cash = (int) round($total * 0.5);
        $qris = (int) round($total * 0.3);

        return [
            'store_id' => (string) Str::uuid(),
            'summary_date' => today()->toDateString(),
            'transactions_count' => fake()->numberBetween(1, 40),
            'items_sold' => fake()->numberBetween(1, 120),
            'subtotal' => $subtotal,
            'discount_total' => $discount,
            'total' => $total,
            'cash_in' => $total,
            'cash_total' => $cash,
            'qris_total' => $qris,
            'transfer_total' => $total - $cash - $qris,
            'card_total' => 0,
        ];
    }
}

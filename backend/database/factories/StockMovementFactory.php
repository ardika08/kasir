<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StockMovement>
 */
class StockMovementFactory extends Factory
{
    protected $model = StockMovement::class;

    public function definition(): array
    {
        $before = fake()->numberBetween(0, 50);
        $quantity = fake()->numberBetween(1, 10);

        return [
            'store_id' => (string) \Illuminate\Support\Str::uuid(),
            'product_id' => Product::factory(),
            'user_id' => null,
            'type' => 'restock',
            'quantity' => $quantity,
            'stock_before' => $before,
            'stock_after' => $before + $quantity,
            'reference_type' => null,
            'reference_id' => null,
            'notes' => null,
            'occurred_at' => now(),
        ];
    }
}

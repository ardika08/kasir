<?php

namespace Database\Factories;

use App\Models\OpenBill;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<OpenBill>
 */
class OpenBillFactory extends Factory
{
    protected $model = OpenBill::class;

    public function definition(): array
    {
        $total = fake()->numberBetween(10_000, 400_000);

        return [
            'store_id' => (string) Str::uuid(),
            'user_id' => null,
            'customer_name' => fake()->name(),
            'subtotal' => $total,
            'item_discount_total' => 0,
            'order_discount_type' => null,
            'order_discount_value' => null,
            'discount_total' => 0,
            'total' => $total,
            'status' => 'open',
            'completed_transaction_id' => null,
            'is_sample' => false,
        ];
    }
}

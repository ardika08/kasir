<?php

namespace Database\Factories;

use App\Models\Transaction;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Transaction>
 */
class TransactionFactory extends Factory
{
    protected $model = Transaction::class;

    public function definition(): array
    {
        $total = fake()->numberBetween(10_000, 500_000);

        return [
            'store_id' => (string) Str::uuid(),
            'user_id' => null,
            'transaction_number' => 'TRX-'.now()->format('Ymd').'-'.strtoupper(Str::random(6)),
            'subtotal' => $total,
            'item_discount_total' => 0,
            'order_discount_type' => null,
            'order_discount_value' => null,
            'discount_total' => 0,
            'total' => $total,
            'paid_total' => $total,
            'change_total' => 0,
            'status' => 'completed',
            'source' => 'pos',
            'notes' => null,
            'is_sample' => false,
            'occurred_at' => now(),
        ];
    }

    public function sample(): static
    {
        return $this->state(fn (array $attributes) => ['is_sample' => true]);
    }
}

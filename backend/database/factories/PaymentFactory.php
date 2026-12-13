<?php

namespace Database\Factories;

use App\Models\Payment;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Payment>
 */
class PaymentFactory extends Factory
{
    protected $model = Payment::class;

    public function definition(): array
    {
        $amount = fake()->numberBetween(10_000, 400_000);

        return [
            'transaction_id' => Transaction::factory(),
            'method' => fake()->randomElement(['cash', 'qris', 'transfer', 'card']),
            'amount' => $amount,
            'tendered_amount' => null,
            'change_amount' => 0,
            'reference_number' => null,
            'notes' => null,
            'paid_at' => now(),
        ];
    }
}

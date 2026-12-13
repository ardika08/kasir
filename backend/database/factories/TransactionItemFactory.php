<?php

namespace Database\Factories;

use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<TransactionItem>
 */
class TransactionItemFactory extends Factory
{
    protected $model = TransactionItem::class;

    public function definition(): array
    {
        $qty = fake()->numberBetween(1, 5);
        $unitPrice = fake()->numberBetween(5_000, 50_000);
        $gross = $qty * $unitPrice;

        return [
            'transaction_id' => Transaction::factory(),
            'product_id' => null,
            'product_name' => Str::title(fake()->words(2, true)),
            'sku' => strtoupper(fake()->bothify('SKU-####')),
            'unit_name' => 'pcs',
            'qty' => $qty,
            'unit_price' => $unitPrice,
            'gross_amount' => $gross,
            'discount_type' => null,
            'discount_value' => null,
            'discount_amount' => 0,
            'subtotal' => $gross,
        ];
    }
}

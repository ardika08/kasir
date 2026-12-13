<?php

namespace Database\Factories;

use App\Models\Store;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Store>
 */
class StoreFactory extends Factory
{
    protected $model = Store::class;

    public function definition(): array
    {
        return [
            'name' => fake()->company(),
            'address' => fake()->address(),
            'phone' => fake()->phoneNumber(),
            'logo_url' => null,
            'plan' => 'free',
            'receipt_width' => '80mm',
            'timezone' => 'Asia/Jakarta',
        ];
    }

    public function premium(): static
    {
        return $this->state(fn (array $attributes) => ['plan' => 'premium']);
    }
}

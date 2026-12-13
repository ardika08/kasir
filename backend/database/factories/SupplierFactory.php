<?php

namespace Database\Factories;

use App\Models\Supplier;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Supplier>
 */
class SupplierFactory extends Factory
{
    protected $model = Supplier::class;

    public function definition(): array
    {
        return [
            'store_id' => (string) Str::uuid(),
            'name' => fake()->unique()->company(),
            'contact' => fake()->phoneNumber(),
            'notes' => fake()->sentence(),
            'is_default' => false,
        ];
    }
}

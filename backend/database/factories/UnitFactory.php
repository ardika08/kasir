<?php

namespace Database\Factories;

use App\Models\Store;
use App\Models\Unit;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Unit>
 */
class UnitFactory extends Factory
{
    protected $model = Unit::class;

    public function definition(): array
    {
        return [
            'store_id' => Store::factory(),
            'name' => fake()->unique()->word(),
            'abbreviation' => fake()->unique()->numerify('u###'),
            'is_default' => false,
        ];
    }
}

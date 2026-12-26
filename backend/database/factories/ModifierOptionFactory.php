<?php

namespace Database\Factories;

use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ModifierOption>
 */
class ModifierOptionFactory extends Factory
{
    protected $model = ModifierOption::class;

    public function definition(): array
    {
        return [
            'modifier_group_id' => ModifierGroup::factory(),
            // Ikut toko grupnya agar isolasi toko konsisten.
            'store_id' => fn (array $attributes) => ModifierGroup::query()
                ->whereKey($attributes['modifier_group_id'])
                ->value('store_id'),
            'name' => 'Opsi '.fake()->unique()->numerify('####'),
            'price' => 0,
            'is_available' => true,
            'sort_order' => 0,
        ];
    }

    public function unavailable(): static
    {
        return $this->state(fn () => ['is_available' => false]);
    }
}

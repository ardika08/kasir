<?php

namespace Database\Factories;

use App\Models\ModifierGroup;
use App\Models\Store;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ModifierGroup>
 */
class ModifierGroupFactory extends Factory
{
    protected $model = ModifierGroup::class;

    public function definition(): array
    {
        return [
            'store_id' => Store::factory(),
            'name' => 'Grup '.fake()->unique()->numerify('####'),
            'min_select' => 0,
            'max_select' => 1,
            'sort_order' => 0,
            'is_sample' => false,
        ];
    }

    /** Grup wajib pilih tepat satu (mis. "Level Pedas"). */
    public function required(int $min = 1, int $max = 1): static
    {
        return $this->state(fn () => ['min_select' => $min, 'max_select' => $max]);
    }
}

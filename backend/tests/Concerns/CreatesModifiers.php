<?php

namespace Tests\Concerns;

use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use App\Models\Product;
use Illuminate\Support\Facades\DB;

/**
 * Pembuat data uji grup pilihan (topping).
 */
trait CreatesModifiers
{
    /**
     * @param  array<int, array{0: string, 1: int|float, 2?: bool}>  $options  [nama, harga, tersedia?]
     */
    protected function modifierGroup(
        string $storeId,
        string $name,
        int $min,
        int $max,
        array $options,
    ): ModifierGroup {
        $group = ModifierGroup::factory()->create([
            'store_id' => $storeId,
            'name' => $name,
            'min_select' => $min,
            'max_select' => $max,
        ]);

        foreach (array_values($options) as $position => $option) {
            ModifierOption::factory()->create([
                'store_id' => $storeId,
                'modifier_group_id' => $group->id,
                'name' => $option[0],
                'price' => $option[1],
                'is_available' => $option[2] ?? true,
                'sort_order' => $position + 1,
            ]);
        }

        return $group->load('options');
    }

    protected function attachGroups(Product $product, ModifierGroup ...$groups): void
    {
        foreach (array_values($groups) as $position => $group) {
            DB::table('product_modifier_groups')->insert([
                'product_id' => $product->id,
                'modifier_group_id' => $group->id,
                'sort_order' => $position + 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    protected function option(ModifierGroup $group, string $name): ModifierOption
    {
        return $group->options->firstWhere('name', $name)
            ?? ModifierOption::withTrashed()->where('modifier_group_id', $group->id)->where('name', $name)->firstOrFail();
    }

    /**
     * @return array{option_id: string, group_id: string}
     */
    protected function pick(ModifierGroup $group, string $name): array
    {
        return ['option_id' => $this->option($group, $name)->id, 'group_id' => $group->id];
    }
}

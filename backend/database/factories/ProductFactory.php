<?php

namespace Database\Factories;

use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    protected $model = Product::class;

    public function definition(): array
    {
        $price = fake()->numberBetween(5_000, 150_000);

        return [
            'store_id' => (string) Str::uuid(),
            'unit_id' => null,
            'category_id' => null,
            'supplier_id' => null,
            'name' => Str::title(fake()->words(3, true)),
            'sku' => strtoupper(fake()->unique()->bothify('SKU-####-??')),
            'barcode' => fake()->unique()->ean13(),
            'price' => $price,
            'cost_price' => (int) round($price * 0.7),
            'stock' => fake()->numberBetween(0, 120),
            'min_stock' => fake()->numberBetween(3, 10),
            'image_url' => null,
            'is_active' => true,
            'is_sample' => false,
        ];
    }
}

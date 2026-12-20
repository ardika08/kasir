<?php

namespace App\Services\Checkout;

use App\Models\Product;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class CheckoutLineBuilder
{
    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array{
     *     products: Collection<string, Product>,
     *     calculator_items: array<int, array<string, mixed>>
     * }
     */
    public function build(string $storeId, array $items): array
    {
        $productIds = collect($items)->pluck('product_id')->unique()->values();

        $products = Product::query()
            ->with('unit:id,name,abbreviation')
            ->where('store_id', $storeId)
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        foreach ($items as $index => $item) {
            $product = $products->get($item['product_id']);

            if ($product === null) {
                throw ValidationException::withMessages([
                    "items.{$index}.product_id" => 'Produk tidak ditemukan pada toko ini.',
                ]);
            }

            if (! $product->is_active) {
                throw ValidationException::withMessages([
                    "items.{$index}.product_id" => 'Produk sudah tidak aktif.',
                ]);
            }
        }

        $calculatorItems = array_map(function (array $item) use ($products) {
            $product = $products->get($item['product_id']);
            $unitPrice = array_key_exists('unit_price', $item) && $item['unit_price'] !== null
                ? (float) $item['unit_price']
                : (float) $product->price;

            return [
                'qty' => $item['qty'],
                'unit' => $product->unit?->abbreviation ?? ($item['unit_name'] ?? null),
                'unit_price' => $unitPrice,
                'discount' => $item['discount'] ?? null,
            ];
        }, $items);

        return [
            'products' => $products,
            'calculator_items' => $calculatorItems,
        ];
    }
}

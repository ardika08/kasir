<?php

namespace App\Services\Checkout;

use App\Models\Product;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class CheckoutLineBuilder
{
    public function __construct(private readonly ModifierResolver $modifiers)
    {
    }

    /**
     * Susun item kalkulator + snapshot pilihan produk (topping).
     *
     * Kontrak harga: "unit_price" dari klien adalah harga DASAR per unit (tanpa
     * opsi). Harga efektif = harga dasar + jumlah harga opsi; inilah yang
     * dipakai kalkulator (gross, diskon) dan disimpan sebagai unit_price item.
     *
     * Baris di $preserved (indeks => snapshot lama) tidak divalidasi ulang oleh
     * resolver: snapshot pilihannya dipakai apa adanya. Dipakai saat mengedit
     * Open Bill agar baris lama yang tidak berubah tetap diterima walau opsinya
     * kini habis, berubah harga, atau grupnya sudah dilepas dari produk.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @param  string  $modifierMode  ModifierResolver::MODE_STRICT (online) atau MODE_OFFLINE (sinkron)
     * @param  array<int, array{base_unit_price: float|null, modifiers: list<array<string, mixed>>|null, modifiers_total: float}>  $preserved
     * @return array{
     *     products: Collection<string, Product>,
     *     calculator_items: array<int, array<string, mixed>>,
     *     item_extras: array<int, array{base_unit_price: float, modifiers: list<array<string, mixed>>|null, modifiers_total: float}>
     * }
     */
    public function build(
        string $storeId,
        array $items,
        string $modifierMode = ModifierResolver::MODE_STRICT,
        array $preserved = [],
    ): array {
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

        $resolved = $this->modifiers->resolve(
            $storeId,
            array_diff_key($items, $preserved),
            $products,
            $modifierMode,
        ) + $preserved;

        $calculatorItems = [];
        $extras = [];

        foreach ($items as $index => $item) {
            $product = $products->get($item['product_id']);
            // Harga dasar: dari klien bila dikirim; baris lama Open Bill memakai
            // harga dasar snapshot-nya; selain itu harga produk saat ini.
            $baseUnitPrice = match (true) {
                array_key_exists('unit_price', $item) && $item['unit_price'] !== null => (float) $item['unit_price'],
                isset($preserved[$index]['base_unit_price']) => (float) $preserved[$index]['base_unit_price'],
                default => (float) $product->price,
            };
            $modifiersTotal = $resolved[$index]['modifiers_total'] ?? 0.0;

            $calculatorItems[$index] = [
                'qty' => $item['qty'],
                'unit' => $product->unit?->abbreviation ?? ($item['unit_name'] ?? null),
                'unit_price' => $baseUnitPrice + $modifiersTotal,
                'discount' => $item['discount'] ?? null,
            ];

            $extras[$index] = [
                'base_unit_price' => round($baseUnitPrice, 2),
                'modifiers' => $resolved[$index]['modifiers'] ?? null,
                'modifiers_total' => $modifiersTotal,
            ];
        }

        return [
            'products' => $products,
            'calculator_items' => $calculatorItems,
            'item_extras' => $extras,
        ];
    }
}

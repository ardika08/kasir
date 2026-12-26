<?php

namespace App\Support;

/**
 * Format snapshot pilihan produk (topping) yang tersimpan di item transaksi,
 * open bill, dan pesanan: [{group_id, group_name, option_id, option_name, price}].
 */
class ModifierSnapshot
{
    /**
     * Snapshot untuk respons API: selalu array (kosong bila tidak ada pilihan).
     *
     * @return list<array{group_id: string|null, group_name: string, option_id: string|null, option_name: string, price: float}>
     */
    public static function forResponse(mixed $modifiers): array
    {
        if (! is_array($modifiers)) {
            return [];
        }

        $rows = [];

        foreach ($modifiers as $entry) {
            if (! is_array($entry)) {
                continue;
            }

            $rows[] = [
                'group_id' => isset($entry['group_id']) ? (string) $entry['group_id'] : null,
                'group_name' => (string) ($entry['group_name'] ?? ''),
                'option_id' => isset($entry['option_id']) ? (string) $entry['option_id'] : null,
                'option_name' => (string) ($entry['option_name'] ?? ''),
                'price' => (float) ($entry['price'] ?? 0),
            ];
        }

        return $rows;
    }

    /**
     * Teks ringkas untuk struk/WA: "Extra Shot (Rp5.000), Less Sugar".
     * Harga hanya ditampilkan bila lebih dari Rp0.
     */
    public static function label(mixed $modifiers): string
    {
        return collect(self::forResponse($modifiers))
            ->map(fn (array $entry) => $entry['price'] > 0
                ? $entry['option_name'].' ('.self::rupiah($entry['price']).')'
                : $entry['option_name'])
            ->implode(', ');
    }

    /**
     * Id opsi terurut, untuk membandingkan isi item (idempotensi sinkron).
     *
     * @return list<string>
     */
    public static function optionIds(mixed $modifiers): array
    {
        $ids = collect(is_array($modifiers) ? $modifiers : [])
            ->map(fn ($entry) => is_array($entry) ? (string) ($entry['option_id'] ?? '') : '')
            ->filter(fn (string $id) => $id !== '')
            ->sort()
            ->values()
            ->all();

        return $ids;
    }

    private static function rupiah(float $amount): string
    {
        return 'Rp'.number_format($amount, 0, ',', '.');
    }
}

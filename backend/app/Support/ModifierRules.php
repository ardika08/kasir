<?php

namespace App\Support;

use App\Models\ModifierGroup;

/**
 * Aturan validasi "modifiers" (pilihan produk) pada item transaksi/open bill.
 * Struktur saja; kepemilikan toko, min/max, dan status habis dicek di
 * App\Services\Checkout\ModifierResolver.
 */
class ModifierRules
{
    /**
     * @return array<string, array<int, string>>
     */
    public static function itemRules(string $itemsPrefix): array
    {
        $max = ModifierGroup::MAX_OPTIONS_PER_GROUP;

        return [
            "{$itemsPrefix}.modifiers" => ['nullable', 'array', "max:{$max}"],
            "{$itemsPrefix}.modifiers.*.option_id" => ['required', 'uuid'],
            "{$itemsPrefix}.modifiers.*.group_id" => ['required', 'uuid'],
            "{$itemsPrefix}.modifiers.*.option_name" => ['nullable', 'string', 'max:'.ModifierGroup::MAX_NAME_LENGTH],
            "{$itemsPrefix}.modifiers.*.group_name" => ['nullable', 'string', 'max:'.ModifierGroup::MAX_NAME_LENGTH],
            "{$itemsPrefix}.modifiers.*.price" => ['nullable', 'numeric', 'min:0', 'max:100000000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public static function itemMessages(string $itemsPrefix): array
    {
        $max = ModifierGroup::MAX_OPTIONS_PER_GROUP;

        return [
            "{$itemsPrefix}.modifiers.array" => 'Format pilihan produk tidak valid.',
            "{$itemsPrefix}.modifiers.max" => "Maksimal {$max} pilihan per item.",
            "{$itemsPrefix}.modifiers.*.option_id.required" => 'ID opsi pilihan wajib dikirim.',
            "{$itemsPrefix}.modifiers.*.option_id.uuid" => 'ID opsi pilihan tidak valid.',
            "{$itemsPrefix}.modifiers.*.group_id.required" => 'ID grup pilihan wajib dikirim.',
            "{$itemsPrefix}.modifiers.*.group_id.uuid" => 'ID grup pilihan tidak valid.',
            "{$itemsPrefix}.modifiers.*.price.numeric" => 'Harga opsi harus berupa angka.',
            "{$itemsPrefix}.modifiers.*.price.min" => 'Harga opsi tidak boleh negatif.',
        ];
    }
}

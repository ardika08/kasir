<?php

namespace App\Support;

/**
 * Aturan kuantitas yang sama dengan frontend (src/lib/cart.ts):
 * satuan timbang/takar boleh pecahan maks 3 desimal, satuan lain wajib bulat.
 */
final class Quantity
{
    /** Satuan yang boleh dijual pecahan. */
    public const DECIMAL_UNITS = ['kg', 'liter', 'l', 'ons', 'gram', 'g'];

    public const MAX_QTY = 100000.0;

    public static function allowsDecimal(?string $unit): bool
    {
        if ($unit === null) {
            return false;
        }

        return in_array(strtolower(trim($unit)), self::DECIMAL_UNITS, true);
    }

    /** Bulat → int, pecahan → float 3 desimal. */
    public static function number(mixed $value): int|float|null
    {
        if ($value === null || $value === '') {
            return null;
        }

        $number = round((float) $value, 3);

        if (abs($number - round($number)) < 1e-9) {
            return (int) round($number);
        }

        return $number;
    }

    public static function positiveError(
        mixed $value,
        ?string $unit,
        string $label = 'Jumlah item',
        float $max = self::MAX_QTY,
    ): ?string {
        if (! is_numeric($value)) {
            return "{$label} harus berupa angka.";
        }

        $number = (float) $value;

        if ($number <= 0) {
            return "{$label} minimal 0,001.";
        }

        if ($number > $max) {
            return "{$label} maksimal ".self::format($max).'.';
        }

        if (abs($number - round($number, 3)) > 1e-9) {
            return "{$label} maksimal 3 angka di belakang koma.";
        }

        if (round($number, 3) <= 0) {
            return "{$label} minimal 0,001.";
        }

        if (! self::allowsDecimal($unit) && abs($number - round($number)) > 1e-9) {
            return 'Jumlah untuk satuan '.($unit ?: 'ini').' harus bilangan bulat.';
        }

        return null;
    }

    public static function movementError(mixed $value, ?string $unit, string $label = 'Jumlah perubahan stok'): ?string
    {
        if (! is_numeric($value)) {
            return "{$label} harus berupa angka.";
        }

        $number = (float) $value;

        if (abs($number) < 0.0005) {
            return "{$label} tidak boleh 0.";
        }

        if (abs($number) > self::MAX_QTY) {
            return "{$label} maksimal ".self::format(self::MAX_QTY).'.';
        }

        if (abs($number - round($number, 3)) > 1e-9) {
            return "{$label} maksimal 3 angka di belakang koma.";
        }

        if (! self::allowsDecimal($unit) && abs($number - round($number)) > 1e-9) {
            return 'Jumlah untuk satuan '.($unit ?: 'ini').' harus bilangan bulat.';
        }

        return null;
    }

    public static function nonNegativeError(mixed $value, ?string $unit, string $label = 'Stok'): ?string
    {
        if (! is_numeric($value)) {
            return "{$label} harus berupa angka.";
        }

        $number = (float) $value;

        if ($number < 0) {
            return "{$label} tidak boleh negatif.";
        }

        if ($number > self::MAX_QTY) {
            return "{$label} maksimal ".self::format(self::MAX_QTY).'.';
        }

        if (abs($number - round($number, 3)) > 1e-9) {
            return "{$label} maksimal 3 angka di belakang koma.";
        }

        if (! self::allowsDecimal($unit) && abs($number - round($number)) > 1e-9) {
            return "{$label} untuk satuan ".($unit ?: 'ini').' harus bilangan bulat.';
        }

        return null;
    }

    private static function format(float $number): string
    {
        return rtrim(rtrim(number_format($number, 3, ',', '.'), '0'), ',');
    }
}

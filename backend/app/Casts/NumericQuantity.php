<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * Cast angka kuantitas desimal: bilangan bulat tetap int (kompatibel dengan
 * data lama), pecahan dikembalikan sebagai float 3 desimal (mis. 0.5, 23.5).
 */
class NumericQuantity implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): int|float|null
    {
        return $this->normalize($value);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): int|float|null
    {
        return $this->normalize($value);
    }

    private function normalize(mixed $value): int|float|null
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
}

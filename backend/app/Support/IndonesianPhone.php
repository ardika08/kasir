<?php

namespace App\Support;

final class IndonesianPhone
{
    /**
     * Nomor seluler Indonesia: awalan 08, 628, atau +628, boleh dipisah spasi/strip.
     */
    public static function isValid(mixed $value): bool
    {
        if (! is_string($value)) {
            return false;
        }

        $compact = preg_replace('/[\s\-\.]/', '', trim($value));

        if (! is_string($compact) || $compact === '') {
            return false;
        }

        return (bool) preg_match('/^(\+62|62|0)8[1-9][0-9]{6,11}$/', $compact);
    }
}

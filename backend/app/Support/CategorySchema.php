<?php

namespace App\Support;

use Illuminate\Support\Facades\Schema;

/**
 * Penjaga selama migrasi kategori belum dijalankan: kode produk dan sinkron
 * tetap berjalan tanpa menyentuh tabel categories yang belum ada.
 */
class CategorySchema
{
    private static bool $ready = false;

    public static function ready(): bool
    {
        if (self::$ready) {
            return true;
        }

        // Hanya hasil "siap" yang diingat, supaya migrasi yang baru dijalankan langsung terbaca.
        return self::$ready = Schema::hasTable('categories');
    }

    public static function ensureReady(): void
    {
        if (! self::ready()) {
            abort(503, 'Fitur kategori belum siap di server. Hubungi pengelola untuk menjalankan pembaruan database.');
        }
    }
}

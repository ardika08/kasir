<?php

use App\Models\Store;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Toko lama belum punya slug katalog, sehingga tautan katalog publiknya tidak bisa dibuka.
     */
    public function up(): void
    {
        DB::table('stores')
            ->where(fn ($query) => $query->whereNull('catalog_slug')->orWhere('catalog_slug', ''))
            ->orderBy('created_at')
            ->get(['id', 'name'])
            ->each(function ($store) {
                DB::table('stores')->where('id', $store->id)->update([
                    'catalog_slug' => Store::uniqueCatalogSlug((string) $store->name, $store->id),
                ]);
            });
    }

    public function down(): void
    {
        // Slug yang sudah dibagikan ke pembeli tidak dihapus.
    }
};

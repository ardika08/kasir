<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Kategori produk per toko + pemindahan kategori teks lama (products.category)
 * menjadi kategori sungguhan (products.category_id).
 *
 * Aman dijalankan ulang: tabel hanya dibuat bila belum ada, kategori dicari
 * dulu berdasarkan nama ternormalisasi, dan hanya produk yang belum menunjuk
 * kategori valid yang diisi. Kolom teks lama tidak diubah (tetap jadi cadangan).
 */
return new class extends Migration
{
    /**
     * Id kategori contoh dari frontend lama -> nama tampilan + urutan.
     */
    private const LEGACY_NAMES = [
        'minuman' => ['Minuman', 1],
        'makanan' => ['Makanan', 2],
        'snack' => ['Snack', 3],
        'sembako' => ['Sembako', 4],
    ];

    /** Nilai yang berarti "tanpa kategori" di frontend lama. */
    private const IGNORED = ['', 'all', 'semua'];

    public function up(): void
    {
        if (! Schema::hasTable('categories')) {
            Schema::create('categories', function (Blueprint $table) {
                $table->uuid('id')->primary();

                $table->uuid('store_id');
                $table->string('name', 40);
                // Nama huruf kecil tanpa spasi tepi: menjaga nama unik per toko tanpa beda huruf besar/kecil.
                $table->string('normalized_name', 40);
                $table->unsignedInteger('sort_order')->default(0);

                $table->timestamps();

                $table->unique(['store_id', 'normalized_name']);
                $table->index(['store_id', 'sort_order']);
                $table->index(['store_id', 'updated_at']);
            });
            // products(store_id, category_id) sudah diindeks sejak migrasi produk.
        }

        $this->backfillLegacyCategories();
    }

    public function down(): void
    {
        if (! Schema::hasTable('categories')) {
            return;
        }

        // Teks kategori lama tidak pernah dihapus, jadi cukup lepaskan id kategori.
        DB::table('products')
            ->whereIn('category_id', DB::table('categories')->select('id'))
            ->update(['category_id' => null]);

        Schema::dropIfExists('categories');
    }

    private function backfillLegacyCategories(): void
    {
        $now = now();
        $validCategoryIds = DB::table('categories')->pluck('id')->flip();

        // category_id lama tidak pernah menunjuk tabel apa pun; id yatim dilepas.
        $orphanIds = DB::table('products')
            ->whereNotNull('category_id')
            ->pluck('category_id', 'id')
            ->reject(fn ($categoryId) => $validCategoryIds->has($categoryId))
            ->keys();

        foreach ($orphanIds->chunk(500) as $chunk) {
            DB::table('products')->whereIn('id', $chunk->all())->update(['category_id' => null]);
        }

        $rows = DB::table('products')
            ->whereNull('category_id')
            ->whereNotNull('category')
            ->whereNotNull('store_id')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get(['id', 'store_id', 'category']);

        $byStore = [];

        foreach ($rows as $row) {
            $text = trim((string) $row->category);
            $key = mb_strtolower($text);

            if (in_array($key, self::IGNORED, true)) {
                continue;
            }

            $byStore[$row->store_id][$key]['label'] ??= $text;
            $byStore[$row->store_id][$key]['products'][] = $row->id;
        }

        foreach ($byStore as $storeId => $groups) {
            uksort($groups, function (string $a, string $b): int {
                $orderA = self::LEGACY_NAMES[$a][1] ?? PHP_INT_MAX;
                $orderB = self::LEGACY_NAMES[$b][1] ?? PHP_INT_MAX;

                return $orderA <=> $orderB ?: strcmp($a, $b);
            });

            $nextOrder = (int) DB::table('categories')->where('store_id', $storeId)->max('sort_order');

            foreach ($groups as $key => $group) {
                $name = mb_substr(self::LEGACY_NAMES[$key][0] ?? $group['label'], 0, 40);
                $normalized = mb_substr($key, 0, 40);

                $categoryId = DB::table('categories')
                    ->where('store_id', $storeId)
                    ->where('normalized_name', $normalized)
                    ->value('id');

                if ($categoryId === null) {
                    $categoryId = (string) Str::uuid();
                    $nextOrder++;

                    DB::table('categories')->insert([
                        'id' => $categoryId,
                        'store_id' => $storeId,
                        'name' => $name,
                        'normalized_name' => $normalized,
                        'sort_order' => $nextOrder,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }

                foreach (array_chunk($group['products'], 500) as $chunk) {
                    DB::table('products')
                        ->whereIn('id', $chunk)
                        ->where('store_id', $storeId)
                        ->whereNull('category_id')
                        ->update(['category_id' => $categoryId, 'updated_at' => $now]);
                }
            }
        }
    }
};

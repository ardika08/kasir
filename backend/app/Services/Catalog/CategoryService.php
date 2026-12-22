<?php

namespace App\Services\Catalog;

use App\Models\Category;
use App\Models\Product;
use App\Support\CategorySchema;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CategoryService
{
    public function nextSortOrder(string $storeId): int
    {
        return ((int) Category::query()->where('store_id', $storeId)->max('sort_order')) + 1;
    }

    public function nameTaken(string $storeId, string $name, ?string $ignoreId = null): bool
    {
        return Category::query()
            ->where('store_id', $storeId)
            ->where('normalized_name', Category::normalize($name))
            ->when($ignoreId !== null, fn ($query) => $query->whereKeyNot($ignoreId))
            ->exists();
    }

    /**
     * Kategori milik toko ini, atau null. Kategori toko lain diperlakukan sama
     * dengan yang tidak ada, sehingga keberadaannya tidak bocor.
     */
    public function findForStore(string $storeId, ?string $categoryId): ?Category
    {
        if ($categoryId === null || $categoryId === '' || ! CategorySchema::ready()) {
            return null;
        }

        return Category::query()->where('store_id', $storeId)->whereKey($categoryId)->first();
    }

    /**
     * Pastikan category_id milik toko ini; lempar 422 bila tidak.
     */
    public function assertBelongsToStore(string $storeId, mixed $categoryId, string $field = 'category_id'): ?string
    {
        if ($categoryId === null || $categoryId === '') {
            return null;
        }

        CategorySchema::ensureReady();

        if ($this->findForStore($storeId, (string) $categoryId) === null) {
            throw ValidationException::withMessages([
                $field => 'Kategori tidak ditemukan pada toko ini.',
            ]);
        }

        return (string) $categoryId;
    }

    /**
     * Klien lama mengirim teks kategori (mis. "minuman"). Ubah jadi kategori toko:
     * pakai yang namanya sama (tanpa beda huruf besar/kecil) atau buat baru.
     */
    public function resolveLegacyText(string $storeId, mixed $text): ?string
    {
        $value = trim((string) ($text ?? ''));
        $key = Category::normalize($value);

        if (in_array($key, ['', 'all', 'semua'], true) || ! CategorySchema::ready()) {
            return null;
        }

        // Tab lama (kode sebelum pembaruan) yang berbagi data dengan tab baru bisa
        // mengirim id kategori toko sebagai teks. Jangan jadikan UUID nama kategori.
        if (Str::isUuid($value)) {
            return $this->findForStore($storeId, $value)?->id;
        }

        $name = mb_substr(Category::LEGACY_NAMES[$key] ?? $value, 0, Category::MAX_NAME_LENGTH);

        $existing = Category::query()
            ->where('store_id', $storeId)
            ->where('normalized_name', Category::normalize($name))
            ->first();

        if ($existing !== null) {
            return $existing->id;
        }

        return Category::create([
            'store_id' => $storeId,
            'name' => $name,
            'sort_order' => $this->nextSortOrder($storeId),
        ])->id;
    }

    /**
     * Hapus kategori; produk yang memakainya menjadi tanpa kategori.
     *
     * @return int jumlah produk yang dilepas dari kategori
     */
    public function delete(Category $category): int
    {
        return DB::transaction(function () use ($category) {
            $affected = Product::withTrashed()
                ->where('store_id', $category->store_id)
                ->where('category_id', $category->id)
                ->update([
                    'category_id' => null,
                    'category' => null,
                    'updated_at' => now(),
                ]);

            $category->delete();

            return $affected;
        });
    }

    /**
     * Geser kategori satu langkah ke atas/bawah lalu rapikan urutan 1..n.
     *
     * @return Collection<int, Category>
     */
    public function move(Category $category, string $direction): Collection
    {
        return DB::transaction(function () use ($category, $direction) {
            $ordered = $this->ordered($category->store_id)->values();
            $index = $ordered->search(fn (Category $item) => $item->id === $category->id);
            $target = $direction === 'up' ? $index - 1 : $index + 1;

            if ($index !== false && $target >= 0 && $target < $ordered->count()) {
                $items = $ordered->all();
                [$items[$index], $items[$target]] = [$items[$target], $items[$index]];
                $ordered = collect($items);
            }

            foreach ($ordered as $position => $item) {
                if ($item->sort_order !== $position + 1) {
                    $item->sort_order = $position + 1;
                    $item->save();
                }
            }

            return $this->ordered($category->store_id);
        });
    }

    /**
     * @return Collection<int, Category>
     */
    public function ordered(string $storeId): Collection
    {
        return Category::query()
            ->where('store_id', $storeId)
            ->withCount('products')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }
}

<?php

namespace App\Services\Catalog;

use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use App\Models\Product;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Master data grup pilihan (topping) per toko: simpan grup + opsi (sinkron
 * penuh), tempel ke produk, dan hapus. Dipakai REST dan /sync/push.
 */
class ModifierGroupService
{
    /**
     * Relasi untuk respons API: opsi aktif (urut sort_order) + produk yang memakai.
     *
     * @return array<int|string, mixed>
     */
    public static function apiRelations(): array
    {
        return [
            'options',
            'products' => fn ($query) => $query->select('products.id'),
        ];
    }

    /**
     * @return Collection<int, ModifierGroup>
     */
    public function ordered(string $storeId): Collection
    {
        return ModifierGroup::query()
            ->where('store_id', $storeId)
            ->with(self::apiRelations())
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    public function nextSortOrder(string $storeId): int
    {
        return ((int) ModifierGroup::query()->where('store_id', $storeId)->max('sort_order')) + 1;
    }

    public function nameTaken(string $storeId, string $name, ?string $ignoreId = null): bool
    {
        return ModifierGroup::query()
            ->where('store_id', $storeId)
            ->where('normalized_name', ModifierGroup::normalize($name))
            ->when($ignoreId !== null, fn ($query) => $query->whereKeyNot($ignoreId))
            ->exists();
    }

    /**
     * Buat atau perbarui grup beserta opsinya.
     *
     * Opsi disinkron penuh: opsi yang tidak dikirim dihapus (soft delete). Opsi
     * dengan id baru (mis. dibuat offline) dibuat memakai id tersebut. Bila
     * "product_ids" ada di $data, daftar produk yang memakai grup disamakan.
     *
     * @param  array<string, mixed>  $data
     * @return array{group: ModifierGroup, changed: bool}
     */
    public function save(string $storeId, ?ModifierGroup $group, array $data): array
    {
        return DB::transaction(function () use ($storeId, $group, $data) {
            $isNew = $group === null;
            $group ??= new ModifierGroup;

            if ($isNew) {
                if (! empty($data['id'])) {
                    $group->id = (string) $data['id'];
                }
                $group->store_id = $storeId;
            }

            if ($group->trashed()) {
                $group->restore();
            }

            $name = array_key_exists('name', $data)
                ? trim((string) $data['name'])
                : (string) $group->name;

            if ($this->nameTaken($storeId, $name, $group->id)) {
                throw ValidationException::withMessages([
                    'name' => 'Nama grup pilihan sudah digunakan.',
                ]);
            }

            // Selalu hitung ulang normalized_name dari nama (termasuk saat restore,
            // karena hapus grup mengosongkannya) agar indeks unik tetap berlaku.
            $group->name = $name;
            $group->normalized_name = ModifierGroup::normalize($name);

            foreach (['min_select', 'max_select', 'sort_order'] as $field) {
                if (array_key_exists($field, $data) && $data[$field] !== null) {
                    $group->{$field} = (int) $data[$field];
                }
            }

            if (array_key_exists('is_sample', $data) && $data['is_sample'] !== null) {
                $group->is_sample = (bool) $data['is_sample'];
            }

            if ($isNew) {
                $group->min_select ??= 0;
                $group->max_select ??= 1;
                $group->sort_order ??= $this->nextSortOrder($storeId);
            }

            $this->assertSelectRange((int) $group->min_select, (int) $group->max_select);

            $changed = $isNew || $group->isDirty();

            try {
                $group->save();
            } catch (UniqueConstraintViolationException) {
                // Balapan dua simpan dengan nama sama: indeks unik yang menjaga.
                throw ValidationException::withMessages([
                    'name' => 'Nama grup pilihan sudah digunakan.',
                ]);
            }

            if (array_key_exists('options', $data) && is_array($data['options'])) {
                $changed = $this->syncOptions($group, $data['options']) || $changed;
            }

            if (array_key_exists('product_ids', $data) && is_array($data['product_ids'])) {
                $changed = $this->syncProductsForGroup($group, $data['product_ids']) || $changed;
            }

            if ($changed && ! $group->wasRecentlyCreated) {
                $group->touch();
            }

            return [
                'group' => $group->fresh(self::apiRelations()),
                'changed' => $changed,
            ];
        });
    }

    /**
     * Hapus grup: lepas dari semua produk, hapus opsinya, lalu soft delete grup.
     * Nama dikosongkan dari indeks unik agar bisa dipakai lagi.
     */
    public function delete(ModifierGroup $group): void
    {
        DB::transaction(function () use ($group) {
            $productIds = DB::table('product_modifier_groups')
                ->where('modifier_group_id', $group->id)
                ->pluck('product_id')
                ->all();

            DB::table('product_modifier_groups')->where('modifier_group_id', $group->id)->delete();
            $this->touchProducts($productIds);

            ModifierOption::query()
                ->where('modifier_group_id', $group->id)
                ->update(['deleted_at' => now(), 'updated_at' => now()]);

            $group->forceFill(['normalized_name' => null])->save();
            $group->delete();
        });
    }

    public function setAvailability(ModifierOption $option, bool $available): ModifierOption
    {
        $option->is_available = $available;
        $option->save();

        return $option;
    }

    /**
     * Samakan grup yang ditempel ke produk, sesuai urutan array.
     *
     * @param  array<int, mixed>  $groupIds
     */
    public function syncGroupsForProduct(Product $product, array $groupIds, string $field = 'modifier_group_ids'): bool
    {
        $groupIds = array_values(array_unique(array_map('strval', $groupIds)));

        if (count($groupIds) > ModifierGroup::MAX_GROUPS_PER_PRODUCT) {
            throw ValidationException::withMessages([
                $field => 'Satu produk maksimal memiliki '.ModifierGroup::MAX_GROUPS_PER_PRODUCT.' grup pilihan.',
            ]);
        }

        $this->assertGroupsBelongToStore((string) $product->store_id, $groupIds, $field);

        // Kunci baris produk agar dua penyimpanan bersamaan tidak saling menimpa
        // pivot (hapus + sisip) lalu bentrok primary key.
        Product::withTrashed()->whereKey($product->id)->lockForUpdate()->value('id');

        $current = DB::table('product_modifier_groups')
            ->where('product_id', $product->id)
            ->orderBy('sort_order')
            ->pluck('modifier_group_id')
            ->map(fn ($id) => (string) $id)
            ->all();

        if ($current === $groupIds) {
            return false;
        }

        $now = now();
        DB::table('product_modifier_groups')->where('product_id', $product->id)->delete();

        if ($groupIds !== []) {
            DB::table('product_modifier_groups')->insert(array_map(fn (string $groupId, int $position) => [
                'product_id' => $product->id,
                'modifier_group_id' => $groupId,
                'sort_order' => $position + 1,
                'created_at' => $now,
                'updated_at' => $now,
            ], $groupIds, array_keys($groupIds)));
        }

        // Grup yang berubah daftar produknya ikut dikirim ulang lewat /sync/pull.
        ModifierGroup::query()
            ->whereIn('id', array_unique([...$current, ...$groupIds]))
            ->update(['updated_at' => $now]);

        $product->touch();

        return true;
    }

    /**
     * Pastikan semua id grup milik toko ini dan belum dihapus.
     *
     * @param  array<int, string>  $groupIds
     */
    public function assertGroupsBelongToStore(string $storeId, array $groupIds, string $field = 'modifier_group_ids'): void
    {
        if ($groupIds === []) {
            return;
        }

        $found = ModifierGroup::query()
            ->where('store_id', $storeId)
            ->whereIn('id', $groupIds)
            ->count();

        if ($found !== count($groupIds)) {
            throw ValidationException::withMessages([
                $field => 'Grup pilihan tidak ditemukan pada toko ini.',
            ]);
        }
    }

    public function assertSelectRange(int $min, int $max, string $prefix = ''): void
    {
        if ($max < 1) {
            throw ValidationException::withMessages([
                $prefix.'max_select' => 'Maksimal pilihan minimal 1.',
            ]);
        }

        if ($min < 0 || $min > $max) {
            throw ValidationException::withMessages([
                $prefix.'min_select' => 'Minimal pilihan tidak boleh lebih dari maksimal pilihan.',
            ]);
        }
    }

    /**
     * @param  array<int, mixed>  $options
     */
    private function syncOptions(ModifierGroup $group, array $options): bool
    {
        if (count($options) > ModifierGroup::MAX_OPTIONS_PER_GROUP) {
            throw ValidationException::withMessages([
                'options' => 'Satu grup maksimal memiliki '.ModifierGroup::MAX_OPTIONS_PER_GROUP.' opsi.',
            ]);
        }

        $existing = ModifierOption::withTrashed()
            ->where('modifier_group_id', $group->id)
            ->get()
            ->keyBy('id');

        $changed = false;
        $keptIds = [];
        $seenNames = [];

        foreach (array_values($options) as $position => $payload) {
            if (! is_array($payload)) {
                continue;
            }

            $name = trim((string) ($payload['name'] ?? ''));
            $nameKey = mb_strtolower($name);

            if (isset($seenNames[$nameKey])) {
                throw ValidationException::withMessages([
                    "options.{$position}.name" => 'Nama opsi dalam satu grup tidak boleh sama.',
                ]);
            }
            $seenNames[$nameKey] = true;

            $id = isset($payload['id']) && is_string($payload['id']) && $payload['id'] !== ''
                ? $payload['id']
                : null;

            $option = $id !== null ? $existing->get($id) : null;

            if ($option === null && $id !== null && ModifierOption::withTrashed()->whereKey($id)->exists()) {
                // Id milik grup/toko lain: tolak tanpa menyebut pemiliknya.
                throw ValidationException::withMessages([
                    "options.{$position}.id" => 'ID opsi sudah digunakan.',
                ]);
            }

            if ($option === null) {
                $option = new ModifierOption;
                $option->id = $id ?? (string) Str::uuid();
                $option->store_id = $group->store_id;
                $option->modifier_group_id = $group->id;
            } elseif ($option->trashed()) {
                $option->restore();
                $changed = true;
            }

            $option->name = $name;
            $option->price = round((float) ($payload['price'] ?? 0), 2);
            if (array_key_exists('is_available', $payload) && $payload['is_available'] !== null) {
                $option->is_available = (bool) $payload['is_available'];
            } elseif (! $option->exists) {
                $option->is_available = true;
            }
            $option->sort_order = isset($payload['sort_order']) && $payload['sort_order'] !== null
                ? (int) $payload['sort_order']
                : $position + 1;

            if (! $option->exists || $option->isDirty()) {
                $changed = true;
                $option->save();
            }

            $keptIds[] = $option->id;
        }

        $removed = $existing
            ->reject(fn (ModifierOption $option) => $option->trashed() || in_array($option->id, $keptIds, true));

        foreach ($removed as $option) {
            $option->delete();
            $changed = true;
        }

        return $changed;
    }

    /**
     * Samakan daftar produk yang memakai grup ini. Produk baru ditaruh di urutan
     * terakhir pada produknya; urutan grup lain tidak berubah.
     *
     * $lenient (jalur /sync/push): produk milik toko ini yang sudah dihapus
     * dilewati diam-diam (perangkat bisa tertinggal) dan pivot lamanya tidak
     * disentuh. Id yang bukan milik toko tetap ditolak. REST selalu ketat.
     *
     * @param  array<int, mixed>  $productIds
     */
    public function syncProductsForGroup(ModifierGroup $group, array $productIds, bool $lenient = false): bool
    {
        $productIds = array_values(array_unique(array_map('strval', $productIds)));
        $skipped = [];

        if ($productIds !== []) {
            $found = Product::query()
                ->when($lenient, fn ($query) => $query->withTrashed())
                ->where('store_id', $group->store_id)
                ->whereIn('id', $productIds)
                ->lockForUpdate()
                ->get(['id', 'deleted_at']);

            if ($found->count() !== count($productIds)) {
                throw ValidationException::withMessages([
                    'product_ids' => 'Produk tidak ditemukan pada toko ini.',
                ]);
            }

            $skipped = $found
                ->filter(fn (Product $product) => $product->trashed())
                ->pluck('id')
                ->map(fn ($id) => (string) $id)
                ->all();
            $productIds = array_values(array_diff($productIds, $skipped));
        }

        $current = DB::table('product_modifier_groups')
            ->where('modifier_group_id', $group->id)
            ->pluck('product_id')
            ->map(fn ($id) => (string) $id)
            ->all();

        $toAttach = array_values(array_diff($productIds, $current));
        $toDetach = array_values(array_diff($current, $productIds, $skipped));

        if ($toAttach === [] && $toDetach === []) {
            return false;
        }

        $now = now();

        if ($toDetach !== []) {
            DB::table('product_modifier_groups')
                ->where('modifier_group_id', $group->id)
                ->whereIn('product_id', $toDetach)
                ->delete();
        }

        if ($toAttach !== []) {
            // Satu kueri agregat untuk jumlah & urutan terakhir per produk.
            $stats = DB::table('product_modifier_groups')
                ->whereIn('product_id', $toAttach)
                ->groupBy('product_id')
                ->selectRaw('product_id, COUNT(*) as total, MAX(sort_order) as max_order')
                ->get()
                ->keyBy(fn ($row) => (string) $row->product_id);

            $rows = [];

            foreach ($toAttach as $productId) {
                $row = $stats->get($productId);

                if ($row !== null && (int) $row->total >= ModifierGroup::MAX_GROUPS_PER_PRODUCT) {
                    throw ValidationException::withMessages([
                        'product_ids' => 'Satu produk maksimal memiliki '.ModifierGroup::MAX_GROUPS_PER_PRODUCT.' grup pilihan.',
                    ]);
                }

                $rows[] = [
                    'product_id' => $productId,
                    'modifier_group_id' => $group->id,
                    'sort_order' => ((int) ($row->max_order ?? 0)) + 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            DB::table('product_modifier_groups')->insert($rows);
        }

        $this->touchProducts([...$toAttach, ...$toDetach]);

        // product_ids grup berubah: grup ikut dikirim ulang lewat /sync/pull incremental.
        $group->touch();

        return true;
    }

    /**
     * Produk yang berubah grupnya ikut dikirim ulang lewat /sync/pull.
     *
     * @param  array<int, string>  $productIds
     */
    private function touchProducts(array $productIds): void
    {
        if ($productIds === []) {
            return;
        }

        Product::withTrashed()->whereIn('id', $productIds)->update(['updated_at' => now()]);
    }
}

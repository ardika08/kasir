<?php

namespace App\Services\Checkout;

use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use App\Models\Product;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Mengubah "modifiers" dari klien menjadi snapshot item:
 * [{group_id, group_name, option_id, option_name, price}] + total harga opsi.
 *
 * Dua mode:
 * - STRICT  (checkout online, open bill REST, pesanan katalog publik): opsi harus
 *           milik grup yang tertempel ke produk, min/max per grup dicek, opsi
 *           habis ditolak, nama & harga selalu dari server.
 * - OFFLINE (sinkron antrean offline): data offline adalah sumber kebenaran.
 *           Hanya struktur + kepemilikan toko yang dicek (termasuk opsi/grup yang
 *           sudah dihapus), snapshot nama & harga dari klien diterima, dan
 *           min/max maupun status habis tidak menolak transaksi.
 */
class ModifierResolver
{
    public const MODE_STRICT = 'strict';

    public const MODE_OFFLINE = 'offline';

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @param  Collection<string, Product>  $products
     * @return array<int, array{modifiers: list<array<string, mixed>>|null, modifiers_total: float}>
     */
    public function resolve(string $storeId, array $items, Collection $products, string $mode): array
    {
        return $mode === self::MODE_OFFLINE
            ? $this->resolveOffline($storeId, $items)
            : $this->resolveStrict($storeId, $items, $products);
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @param  Collection<string, Product>  $products
     * @return array<int, array{modifiers: list<array<string, mixed>>|null, modifiers_total: float}>
     */
    private function resolveStrict(string $storeId, array $items, Collection $products): array
    {
        if ($items === []) {
            return [];
        }

        // Grup + opsi aktif yang tertempel ke produk di keranjang (satu kueri).
        $productIds = $products->keys()->all();
        $links = \Illuminate\Support\Facades\DB::table('product_modifier_groups')
            ->whereIn('product_id', $productIds)
            ->orderBy('sort_order')
            ->get(['product_id', 'modifier_group_id']);

        // Selalu dibatasi toko: pivot yang (karena bug/data lama) menunjuk grup
        // toko lain tidak boleh membuat opsi toko lain bisa dipilih.
        $groups = ModifierGroup::query()
            ->where('store_id', $storeId)
            ->whereIn('id', $links->pluck('modifier_group_id')->unique()->all())
            ->with(['options' => fn ($query) => $query->where('store_id', $storeId)])
            ->get()
            ->keyBy('id');

        $groupsByProduct = $links
            ->groupBy('product_id')
            ->map(fn (Collection $rows) => $rows
                ->map(fn ($row) => $groups->get($row->modifier_group_id))
                ->filter()
                ->values());

        $result = [];

        foreach ($items as $index => $item) {
            $productId = (string) ($item['product_id'] ?? '');
            $product = $products->get($productId);
            /** @var Collection<int, ModifierGroup> $attached */
            $attached = $groupsByProduct->get($productId, collect());
            $entries = is_array($item['modifiers'] ?? null) ? array_values($item['modifiers']) : [];
            $field = "items.{$index}.modifiers";

            if ($attached->isEmpty()) {
                if ($entries !== []) {
                    throw ValidationException::withMessages([
                        $field => 'Produk '.($product?->name ?? '').' tidak memiliki pilihan.',
                    ]);
                }

                $result[$index] = ['modifiers' => null, 'modifiers_total' => 0.0];

                continue;
            }

            /** @var Collection<string, array{group: ModifierGroup, option: ModifierOption}> $optionIndex */
            $optionIndex = collect();
            foreach ($attached as $group) {
                foreach ($group->options as $option) {
                    $optionIndex->put($option->id, ['group' => $group, 'option' => $option]);
                }
            }

            $selectedByGroup = [];
            $snapshot = [];
            $seen = [];

            foreach ($entries as $position => $entry) {
                $optionId = is_array($entry) ? (string) ($entry['option_id'] ?? '') : '';
                $entryField = "{$field}.{$position}.option_id";

                if (isset($seen[$optionId])) {
                    throw ValidationException::withMessages([
                        $entryField => 'Pilihan yang sama tidak boleh dipilih dua kali.',
                    ]);
                }
                $seen[$optionId] = true;

                $match = $optionIndex->get($optionId);

                if ($match === null) {
                    throw ValidationException::withMessages([
                        $entryField => 'Pilihan tidak tersedia untuk produk '.($product?->name ?? '').'.',
                    ]);
                }

                $group = $match['group'];
                $option = $match['option'];

                $requestedGroup = is_array($entry) ? ($entry['group_id'] ?? null) : null;
                if (is_string($requestedGroup) && $requestedGroup !== '' && $requestedGroup !== $group->id) {
                    throw ValidationException::withMessages([
                        "{$field}.{$position}.group_id" => 'Pilihan tidak sesuai dengan grupnya.',
                    ]);
                }

                if (! $option->is_available) {
                    throw ValidationException::withMessages([
                        $entryField => "Pilihan \"{$option->name}\" sedang habis.",
                    ]);
                }

                $selectedByGroup[$group->id] = ($selectedByGroup[$group->id] ?? 0) + 1;
                $snapshot[] = [
                    'group_id' => $group->id,
                    'group_name' => $group->name,
                    'option_id' => $option->id,
                    'option_name' => $option->name,
                    'price' => round((float) $option->price, 2),
                ];
            }

            foreach ($attached as $group) {
                $count = $selectedByGroup[$group->id] ?? 0;
                $available = $group->options->where('is_available', true)->count();
                // max_select tidak dipaksa <= jumlah opsi saat simpan; di sini dibatasi.
                $max = min((int) $group->max_select, max(1, $group->options->count()));
                $min = (int) $group->min_select;

                if ($count < $min) {
                    $message = $available < $min
                        ? "Pilihan \"{$group->name}\" untuk {$product?->name} sedang tidak tersedia."
                        : "Pilih minimal {$min} untuk \"{$group->name}\".";

                    throw ValidationException::withMessages([$field => $message]);
                }

                if ($count > $max) {
                    throw ValidationException::withMessages([
                        $field => "Maksimal {$max} pilihan untuk \"{$group->name}\".",
                    ]);
                }
            }

            $result[$index] = $this->finalize($this->sortSnapshot($snapshot, $attached));
        }

        return $result;
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array{modifiers: list<array<string, mixed>>|null, modifiers_total: float}>
     */
    private function resolveOffline(string $storeId, array $items): array
    {
        $optionIds = collect($items)
            ->flatMap(fn ($item) => is_array($item['modifiers'] ?? null) ? $item['modifiers'] : [])
            ->map(fn ($entry) => is_array($entry) ? ($entry['option_id'] ?? null) : null)
            ->filter(fn ($id) => is_string($id) && $id !== '')
            ->unique()
            ->values()
            ->all();

        // withTrashed: opsi/grup bisa dihapus setelah transaksi offline terjadi.
        $options = $optionIds === []
            ? collect()
            : ModifierOption::withTrashed()
                ->where('store_id', $storeId)
                ->whereIn('id', $optionIds)
                ->get()
                ->keyBy('id');

        $groups = $options->isEmpty()
            ? collect()
            : ModifierGroup::withTrashed()
                ->where('store_id', $storeId)
                ->whereIn('id', $options->pluck('modifier_group_id')->unique()->all())
                ->get()
                ->keyBy('id');

        $result = [];

        foreach ($items as $index => $item) {
            $entries = is_array($item['modifiers'] ?? null) ? array_values($item['modifiers']) : [];

            if ($entries === []) {
                $result[$index] = ['modifiers' => null, 'modifiers_total' => 0.0];

                continue;
            }

            $snapshot = [];
            $seen = [];

            foreach ($entries as $position => $entry) {
                $entryField = "items.{$index}.modifiers.{$position}";
                $optionId = is_array($entry) ? (string) ($entry['option_id'] ?? '') : '';
                $option = $options->get($optionId);
                $group = $option !== null ? $groups->get($option->modifier_group_id) : null;

                if ($option === null || $group === null) {
                    throw ValidationException::withMessages([
                        "{$entryField}.option_id" => 'Pilihan produk tidak ditemukan pada toko ini.',
                    ]);
                }

                $requestedGroup = $entry['group_id'] ?? null;
                if (is_string($requestedGroup) && $requestedGroup !== '' && $requestedGroup !== $group->id) {
                    throw ValidationException::withMessages([
                        "{$entryField}.group_id" => 'Pilihan tidak sesuai dengan grupnya.',
                    ]);
                }

                if (isset($seen[$optionId])) {
                    throw ValidationException::withMessages([
                        "{$entryField}.option_id" => 'Pilihan yang sama tidak boleh dipilih dua kali.',
                    ]);
                }
                $seen[$optionId] = true;

                $clientPrice = $entry['price'] ?? null;
                $clientOptionName = trim((string) ($entry['option_name'] ?? ''));
                $clientGroupName = trim((string) ($entry['group_name'] ?? ''));

                $snapshot[] = [
                    'group_id' => $group->id,
                    'group_name' => $clientGroupName !== '' ? mb_substr($clientGroupName, 0, 80) : $group->name,
                    'option_id' => $option->id,
                    'option_name' => $clientOptionName !== '' ? mb_substr($clientOptionName, 0, 80) : $option->name,
                    'price' => is_numeric($clientPrice) && (float) $clientPrice >= 0
                        ? round((float) $clientPrice, 2)
                        : round((float) $option->price, 2),
                ];
            }

            // Urutan dari klien dipertahankan (sesuai yang tercetak di perangkat).
            $result[$index] = $this->finalize($snapshot);
        }

        return $result;
    }

    /**
     * Urutkan snapshot sesuai urutan grup di produk lalu urutan opsi di grup.
     *
     * @param  list<array<string, mixed>>  $snapshot
     * @param  Collection<int, ModifierGroup>  $attached
     * @return list<array<string, mixed>>
     */
    private function sortSnapshot(array $snapshot, Collection $attached): array
    {
        $groupOrder = $attached->pluck('id')->flip();
        $optionOrder = $attached
            ->flatMap(fn (ModifierGroup $group) => $group->options->pluck('id'))
            ->flip();

        usort($snapshot, fn (array $a, array $b) => [
            $groupOrder[$a['group_id']] ?? PHP_INT_MAX,
            $optionOrder[$a['option_id']] ?? PHP_INT_MAX,
        ] <=> [
            $groupOrder[$b['group_id']] ?? PHP_INT_MAX,
            $optionOrder[$b['option_id']] ?? PHP_INT_MAX,
        ]);

        return $snapshot;
    }

    /**
     * @param  list<array<string, mixed>>  $snapshot
     * @return array{modifiers: list<array<string, mixed>>|null, modifiers_total: float}
     */
    private function finalize(array $snapshot): array
    {
        if ($snapshot === []) {
            return ['modifiers' => null, 'modifiers_total' => 0.0];
        }

        return [
            'modifiers' => $snapshot,
            'modifiers_total' => round(array_sum(array_column($snapshot, 'price')), 2),
        ];
    }
}

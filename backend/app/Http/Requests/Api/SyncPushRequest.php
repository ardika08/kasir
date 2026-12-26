<?php

namespace App\Http\Requests\Api;

use App\Models\ModifierGroup;
use App\Models\Product;
use App\Support\ModifierRules;
use App\Models\Unit;
use App\Support\Quantity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Validator;

class SyncPushRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $storeId = app(\App\Support\StoreContext::class)->id();

            $productIds = collect()
                ->merge(collect($this->input('transactions', []))->flatMap(
                    fn ($tx) => is_array($tx) && is_array($tx['items'] ?? null) ? $tx['items'] : [],
                ))
                ->merge(collect($this->input('open_bills', []))->flatMap(
                    fn ($bill) => is_array($bill) && is_array($bill['items'] ?? null) ? $bill['items'] : [],
                ))
                ->merge(collect($this->input('stock_movements', [])))
                ->pluck('product_id')
                ->filter(fn ($id) => is_string($id) && Str::isUuid($id))
                ->unique()
                ->values()
                ->all();

            $products = Product::withTrashed()
                ->with('unit:id,abbreviation')
                ->whereIn('id', $productIds)
                ->get()
                ->keyBy('id');

            foreach (['transactions' => 'items', 'open_bills' => 'items'] as $group => $child) {
                $entries = $this->input($group, []);
                if (! is_array($entries)) {
                    continue;
                }

                foreach ($entries as $index => $entry) {
                    $items = is_array($entry) ? ($entry[$child] ?? null) : null;
                    if (! is_array($items)) {
                        continue;
                    }

                    foreach ($items as $itemIndex => $item) {
                        if (! is_array($item) || ! array_key_exists('qty', $item)) {
                            continue;
                        }

                        $field = "{$group}.{$index}.{$child}.{$itemIndex}.qty";
                        if ($validator->errors()->has($field)) {
                            continue;
                        }

                        $product = $products->get($item['product_id'] ?? '');
                        $unit = $product?->unit?->abbreviation ?? ($item['unit_name'] ?? null);
                        $error = Quantity::positiveError($item['qty'], is_string($unit) ? $unit : null);

                        if ($error !== null) {
                            $validator->errors()->add($field, $error);
                        }
                    }
                }
            }

            $productsPayload = $this->input('products', []);
            if (is_array($productsPayload)) {
                $unitIds = collect($productsPayload)->pluck('unit_id')
                    ->filter(fn ($id) => is_string($id) && Str::isUuid($id))->unique()->values()->all();
                $units = Unit::query()
                    ->where('store_id', $storeId)
                    ->whereIn('id', $unitIds)
                    ->pluck('abbreviation', 'id');

                foreach ($productsPayload as $index => $productPayload) {
                    if (! is_array($productPayload) || ! array_key_exists('stock', $productPayload) || $productPayload['stock'] === null) {
                        continue;
                    }

                    $field = "products.{$index}.stock";
                    if ($validator->errors()->has($field)) {
                        continue;
                    }

                    $unit = isset($productPayload['unit_id']) ? $units->get($productPayload['unit_id']) : null;
                    $error = Quantity::nonNegativeError($productPayload['stock'], is_string($unit) ? $unit : null);

                    if ($error !== null) {
                        $validator->errors()->add($field, $error);
                    }
                }
            }

            $movementsPayload = $this->input('stock_movements', []);
            if (is_array($movementsPayload)) {
                foreach ($movementsPayload as $index => $movement) {
                    if (! is_array($movement) || ! array_key_exists('quantity', $movement)) {
                        continue;
                    }

                    $field = "stock_movements.{$index}.quantity";
                    if ($validator->errors()->has($field)) {
                        continue;
                    }

                    $product = $products->get($movement['product_id'] ?? '');
                    $unit = $product?->unit?->abbreviation;
                    if ($unit === null) {
                        $incoming = collect($this->input('products', []))
                            ->first(fn ($row) => is_array($row) && ($row['id'] ?? null) === ($movement['product_id'] ?? null));
                        if (is_array($incoming) && is_string($incoming['unit_id'] ?? null)) {
                            $incomingUnit = Unit::query()
                                ->where('store_id', $storeId)
                                ->whereKey($incoming['unit_id'])
                                ->value('abbreviation');
                            $unit = is_string($incomingUnit) ? $incomingUnit : null;
                        }
                    }
                    $error = Quantity::movementError($movement['quantity'], is_string($unit) ? $unit : null);

                    if ($error !== null) {
                        $validator->errors()->add($field, $error);
                    }
                }
            }
        });
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'store_id' => ['nullable', 'uuid'],

            'transactions' => ['nullable', 'array', 'max:100'],
            'transactions.*.id' => ['required', 'uuid'],
            'transactions.*.open_bill_id' => ['nullable', 'uuid'],
            'transactions.*.order_id' => ['nullable', 'uuid'],
            'transactions.*.user_id' => ['nullable', 'integer', 'min:1'],
            'transactions.*.customer_name' => ['nullable', 'string', 'max:120'],
            'transactions.*.cashier_name' => ['nullable', 'string', 'max:120'],
            'transactions.*.transaction_number' => ['nullable', 'string', 'max:40'],
            'transactions.*.occurred_at' => ['nullable', 'date'],
            'transactions.*.source' => ['nullable', 'in:pos,wa_order,open_bill'],
            'transactions.*.notes' => ['nullable', 'string', 'max:1000'],
            'transactions.*.is_sample' => ['nullable', 'boolean'],
            'transactions.*.items' => ['required', 'array', 'min:1', 'max:200'],
            'transactions.*.items.*.product_id' => ['required', 'uuid'],
            'transactions.*.items.*.qty' => ['required', 'numeric', 'gt:0', 'max:100000'],
            'transactions.*.items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'transactions.*.items.*.unit_name' => ['nullable', 'string', 'max:32'],
            'transactions.*.items.*.discount' => ['nullable', 'array'],
            'transactions.*.items.*.discount.type' => ['nullable', 'string'],
            'transactions.*.items.*.discount.value' => ['nullable', 'numeric', 'min:0'],
            ...ModifierRules::itemRules('transactions.*.items.*'),
            'transactions.*.order_discount' => ['nullable', 'array'],
            'transactions.*.order_discount.type' => ['nullable', 'string'],
            'transactions.*.order_discount.value' => ['nullable', 'numeric', 'min:0'],
            'transactions.*.payments' => ['required', 'array', 'min:1', 'max:5'],
            'transactions.*.payments.*.method' => ['required', 'string', 'in:cash,qris,transfer,card'],
            'transactions.*.payments.*.amount' => ['required', 'numeric', 'min:0'],
            'transactions.*.payments.*.tendered_amount' => ['nullable', 'numeric', 'min:0'],
            'transactions.*.payments.*.change_amount' => ['nullable', 'numeric', 'min:0'],
            'transactions.*.payments.*.reference_number' => ['nullable', 'string', 'max:120'],
            'transactions.*.payments.*.notes' => ['nullable', 'string', 'max:500'],

            'open_bills' => ['nullable', 'array', 'max:50'],
            'open_bills.*.id' => ['required', 'uuid'],
            'open_bills.*.user_id' => ['nullable', 'integer', 'min:1'],
            'open_bills.*.customer_name' => ['nullable', 'string', 'max:120'],
            'open_bills.*.is_sample' => ['nullable', 'boolean'],
            'open_bills.*.items' => ['required', 'array', 'min:1', 'max:200'],
            'open_bills.*.items.*.product_id' => ['required', 'uuid'],
            'open_bills.*.items.*.qty' => ['required', 'numeric', 'gt:0', 'max:100000'],
            'open_bills.*.items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'open_bills.*.items.*.unit_name' => ['nullable', 'string', 'max:32'],
            'open_bills.*.items.*.discount' => ['nullable', 'array'],
            'open_bills.*.items.*.discount.type' => ['nullable', 'string'],
            'open_bills.*.items.*.discount.value' => ['nullable', 'numeric', 'min:0'],
            ...ModifierRules::itemRules('open_bills.*.items.*'),
            'open_bills.*.order_discount' => ['nullable', 'array'],
            'open_bills.*.order_discount.type' => ['nullable', 'string'],
            'open_bills.*.order_discount.value' => ['nullable', 'numeric', 'min:0'],

            'categories' => ['nullable', 'array', 'max:100'],
            'categories.*.id' => ['required', 'uuid'],
            'categories.*.name' => ['required', 'string', 'max:40'],
            'categories.*.sort_order' => ['nullable', 'integer', 'min:0', 'max:100000'],

            'units' => ['nullable', 'array', 'max:100'],
            'units.*.id' => ['required', 'uuid'],
            'units.*.name' => ['required', 'string', 'max:40'],
            'units.*.abbreviation' => ['required', 'string', 'max:10', 'regex:/^[a-zA-Z0-9]+$/'],
            'units.*.is_default' => ['nullable', 'boolean'],

            'suppliers' => ['nullable', 'array', 'max:100'],
            'suppliers.*.id' => ['required', 'uuid'],
            'suppliers.*.name' => ['required', 'string', 'max:100'],
            'suppliers.*.contact' => ['nullable', 'string', 'max:40'],
            'suppliers.*.notes' => ['nullable', 'string', 'max:300'],

            'products' => ['nullable', 'array', 'max:200'],
            'products.*.id' => ['required', 'uuid'],
            'products.*.name' => ['required', 'string', 'max:160'],
            'products.*.sku' => ['nullable', 'string', 'max:64'],
            'products.*.barcode' => ['nullable', 'string', 'max:64'],
            'products.*.unit_id' => ['nullable', 'uuid'],
            'products.*.category_id' => ['nullable', 'uuid'],
            'products.*.category' => ['nullable', 'string', 'max:40'],
            'products.*.supplier_id' => ['nullable', 'uuid'],
            'products.*.price' => ['required', 'numeric', 'min:0'],
            'products.*.cost_price' => ['nullable', 'numeric', 'min:0'],
            'products.*.stock' => ['nullable', 'numeric', 'min:0'],
            'products.*.min_stock' => ['nullable', 'integer', 'min:0'],
            'products.*.image_url' => ['nullable', 'string', 'max:2048'],
            'products.*.is_active' => ['nullable', 'boolean'],
            'products.*.is_sample' => ['nullable', 'boolean'],
            'products.*.modifier_group_ids' => ['nullable', 'array', 'max:'.ModifierGroup::MAX_GROUPS_PER_PRODUCT],
            'products.*.modifier_group_ids.*' => ['uuid', 'distinct'],

            'modifier_groups' => ['nullable', 'array', 'max:100'],
            'modifier_groups.*.id' => ['required', 'uuid'],
            // Opsional untuk upsert khusus urutan (hanya id + sort_order); wajib saat grup baru dibuat.
            'modifier_groups.*.name' => ['sometimes', 'required', 'string', 'max:'.ModifierGroup::MAX_NAME_LENGTH],
            ...StoreModifierGroupRequest::sharedRules('modifier_groups.*.', true),

            'stock_movements' => ['nullable', 'array', 'max:200'],
            'stock_movements.*.id' => ['required', 'uuid'],
            'stock_movements.*.product_id' => ['required', 'uuid'],
            'stock_movements.*.user_id' => ['nullable', 'integer', 'min:1'],
            'stock_movements.*.type' => ['required', 'in:restock,adjustment'],
            'stock_movements.*.quantity' => ['required', 'numeric', 'not_in:0'],
            'stock_movements.*.notes' => ['nullable', 'string', 'max:500'],
            'stock_movements.*.occurred_at' => ['nullable', 'date'],

            'deleted_categories' => ['nullable', 'array', 'max:100'],
            'deleted_categories.*' => ['uuid'],
            'deleted_units' => ['nullable', 'array', 'max:100'],
            'deleted_units.*' => ['uuid'],
            'deleted_products' => ['nullable', 'array', 'max:100'],
            'deleted_products.*' => ['uuid'],
            'deleted_suppliers' => ['nullable', 'array', 'max:100'],
            'deleted_suppliers.*' => ['uuid'],
            'deleted_open_bills' => ['nullable', 'array', 'max:100'],
            'deleted_open_bills.*' => ['uuid'],
            'deleted_modifier_groups' => ['nullable', 'array', 'max:100'],
            'deleted_modifier_groups.*' => ['uuid'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'store_id.uuid' => 'ID toko tidak valid.',
            'transactions.*.id.required' => 'ID transaksi offline wajib dikirim.',
            'transactions.*.items.required' => 'Transaksi harus memiliki minimal satu item.',
            'transactions.*.payments.required' => 'Pembayaran transaksi wajib dikirim.',
            'open_bills.*.id.required' => 'ID Open Bill offline wajib dikirim.',
            'open_bills.*.items.required' => 'Open Bill harus memiliki minimal satu item.',
            'categories.*.name.required' => 'Nama kategori wajib diisi.',
            'categories.*.name.max' => 'Nama kategori maksimal 40 karakter.',
            ...StoreModifierGroupRequest::sharedMessages('modifier_groups.*.'),
            ...ModifierRules::itemMessages('transactions.*.items.*'),
            ...ModifierRules::itemMessages('open_bills.*.items.*'),
        ];
    }
}

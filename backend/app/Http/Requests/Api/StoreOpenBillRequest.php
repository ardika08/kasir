<?php

namespace App\Http\Requests\Api;

use App\Models\Product;
use App\Support\Quantity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Validator;

class StoreOpenBillRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $items = $this->input('items');

            if (! is_array($items)) {
                return;
            }

            $storeId = app(\App\Support\StoreContext::class)->id();
            $productIds = collect($items)
                ->pluck('product_id')
                ->filter(fn ($id) => is_string($id) && Str::isUuid($id))
                ->all();

            $products = Product::query()
                ->with('unit:id,abbreviation')
                ->where('store_id', $storeId)
                ->whereIn('id', $productIds)
                ->get()
                ->keyBy('id');

            foreach ($items as $index => $item) {
                if (! is_array($item) || ! array_key_exists('qty', $item)) {
                    continue;
                }

                if ($validator->errors()->has("items.{$index}.qty")) {
                    continue;
                }

                $product = $products->get($item['product_id'] ?? '');
                $unit = $product?->unit?->abbreviation ?? ($item['unit_name'] ?? null);
                $error = Quantity::positiveError($item['qty'], is_string($unit) ? $unit : null);

                if ($error !== null) {
                    $validator->errors()->add("items.{$index}.qty", $error);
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
            'id' => ['nullable', 'uuid'],
            'store_id' => ['nullable', 'uuid'],
            'user_id' => ['nullable', 'integer', 'min:1'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'is_sample' => ['nullable', 'boolean'],

            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'uuid'],
            'items.*.qty' => ['required', 'numeric', 'gt:0', 'max:100000'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.unit_name' => ['nullable', 'string', 'max:32'],
            'items.*.discount' => ['nullable', 'array'],
            'items.*.discount.type' => ['nullable', 'string'],
            'items.*.discount.value' => ['nullable', 'numeric', 'min:0'],
            ...\App\Support\ModifierRules::itemRules('items.*'),

            'order_discount' => ['nullable', 'array'],
            'order_discount.type' => ['nullable', 'string'],
            'order_discount.value' => ['nullable', 'numeric', 'min:0'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'store_id.uuid' => 'ID toko tidak valid.',
            'customer_name.max' => 'Nama pelanggan maksimal 120 karakter.',
            'items.required' => 'Open Bill harus memiliki minimal satu item.',
            'items.min' => 'Open Bill harus memiliki minimal satu item.',
            'items.*.product_id.required' => 'Produk pada item wajib dipilih.',
            ...\App\Support\ModifierRules::itemMessages('items.*'),
            'items.*.qty.numeric' => 'Jumlah item harus berupa angka.',
            'items.*.qty.gt' => 'Jumlah item minimal 0,001.',
        ];
    }
}

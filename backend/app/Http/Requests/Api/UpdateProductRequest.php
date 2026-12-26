<?php

namespace App\Http\Requests\Api;

use App\Models\Product;
use App\Models\Unit;
use App\Support\Quantity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $stock = $this->input('stock');

            if ($stock === null || ! is_numeric($stock) || $validator->errors()->has('stock')) {
                return;
            }

            $storeId = $this->user()?->store_id ?? app(\App\Support\StoreContext::class)->id();
            $unit = null;

            if ($this->exists('unit_id')) {
                $unitId = $this->input('unit_id');
                $unit = is_string($unitId)
                    ? Unit::query()->where('store_id', $storeId)->whereKey($unitId)->value('abbreviation')
                    : null;
            } else {
                $product = $this->route('product');
                if ($product instanceof Product && $product->unit_id) {
                    $unit = Unit::query()
                        ->where('store_id', $storeId)
                        ->whereKey($product->unit_id)
                        ->value('abbreviation');
                }
            }

            $error = Quantity::nonNegativeError($stock, is_string($unit) ? $unit : null);

            if ($error !== null) {
                $validator->errors()->add('stock', $error);
            }
        });
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $storeId = $this->user()?->store_id ?? app(\App\Support\StoreContext::class)->id();
        $product = $this->route('product');
        $productId = $product instanceof \App\Models\Product ? $product->id : $product;

        return [
            'store_id' => ['nullable', 'uuid'],
            'name' => ['sometimes', 'required', 'string', 'max:160'],
            'sku' => [
                'sometimes',
                'nullable',
                'string',
                'max:64',
                Rule::unique('products', 'sku')
                    ->where(fn ($query) => $query->where('store_id', $storeId))
                    ->ignore($productId),
            ],
            'barcode' => [
                'sometimes',
                'nullable',
                'string',
                'max:64',
                Rule::unique('products', 'barcode')
                    ->where(fn ($query) => $query->where('store_id', $storeId))
                    ->ignore($productId),
            ],
            'unit_id' => [
                'sometimes',
                'nullable',
                'uuid',
                Rule::exists('units', 'id')->where(fn ($query) => $query->where('store_id', $storeId)),
            ],
            'category_id' => ['sometimes', 'nullable', 'uuid', StoreProductRequest::categoryBelongsToStore($storeId)],
            'category' => ['sometimes', 'nullable', 'string', 'max:40'],
            'supplier_id' => [
                'sometimes',
                'nullable',
                'uuid',
                Rule::exists('suppliers', 'id')->where(
                    fn ($query) => $query
                        ->where('store_id', $storeId)
                        ->whereNull('deleted_at'),
                ),
            ],
            'price' => ['sometimes', 'required', 'numeric', 'min:0'],
            'cost_price' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'stock' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'min_stock' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'photo' => ['sometimes', 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            ...StoreProductRequest::modifierGroupRules(),
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama produk wajib diisi.',
            'sku.unique' => 'SKU sudah digunakan di toko ini.',
            'barcode.unique' => 'Barcode sudah digunakan di toko ini.',
            'unit_id.exists' => 'Satuan tidak ditemukan.',
            'supplier_id.exists' => 'Supplier tidak ditemukan pada toko ini.',
            'photo.image' => 'Foto harus berupa gambar.',
            'photo.mimes' => 'Format foto harus JPG, PNG, atau WEBP.',
            'photo.max' => 'Ukuran foto maksimal 2 MB.',
            ...StoreProductRequest::modifierGroupMessages(),
        ];
    }
}

<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $storeId = $this->input('store_id');
        $product = $this->route('product');
        $productId = $product instanceof \App\Models\Product ? $product->id : $product;

        return [
            'store_id' => ['required', 'uuid'],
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
            'unit_id' => ['sometimes', 'nullable', 'uuid', Rule::exists('units', 'id')],
            'category_id' => ['sometimes', 'nullable', 'uuid'],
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
            'stock' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'min_stock' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'photo' => ['sometimes', 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'store_id.required' => 'Toko wajib dipilih.',
            'name.required' => 'Nama produk wajib diisi.',
            'sku.unique' => 'SKU sudah digunakan di toko ini.',
            'barcode.unique' => 'Barcode sudah digunakan di toko ini.',
            'unit_id.exists' => 'Satuan tidak ditemukan.',
            'supplier_id.exists' => 'Supplier tidak ditemukan pada toko ini.',
            'photo.image' => 'Foto harus berupa gambar.',
            'photo.mimes' => 'Format foto harus JPG, PNG, atau WEBP.',
            'photo.max' => 'Ukuran foto maksimal 2 MB.',
        ];
    }
}

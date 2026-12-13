<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreOpenBillRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'id' => ['nullable', 'uuid'],
            'store_id' => ['required', 'uuid'],
            'user_id' => ['nullable', 'uuid'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'is_sample' => ['nullable', 'boolean'],

            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'uuid'],
            'items.*.qty' => ['required', 'integer', 'min:1', 'max:100000'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.unit_name' => ['nullable', 'string', 'max:32'],
            'items.*.discount' => ['nullable', 'array'],
            'items.*.discount.type' => ['nullable', 'string'],
            'items.*.discount.value' => ['nullable', 'numeric', 'min:0'],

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
            'store_id.required' => 'Toko wajib dipilih.',
            'store_id.uuid' => 'ID toko tidak valid.',
            'customer_name.max' => 'Nama pelanggan maksimal 120 karakter.',
            'items.required' => 'Open Bill harus memiliki minimal satu item.',
            'items.min' => 'Open Bill harus memiliki minimal satu item.',
            'items.*.product_id.required' => 'Produk pada item wajib dipilih.',
            'items.*.qty.min' => 'Jumlah item minimal 1.',
        ];
    }
}

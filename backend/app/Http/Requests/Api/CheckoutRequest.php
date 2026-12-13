<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class CheckoutRequest extends FormRequest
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
            'cashier_name' => ['nullable', 'string', 'max:120'],
            'transaction_number' => ['nullable', 'string', 'max:40'],
            'occurred_at' => ['nullable', 'date'],
            'source' => ['nullable', 'in:pos,wa_order,open_bill'],
            'notes' => ['nullable', 'string', 'max:1000'],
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

            'payments' => ['required', 'array', 'min:1', 'max:5'],
            'payments.*.method' => ['required', 'string', 'in:cash,qris,transfer,card'],
            'payments.*.amount' => ['required', 'numeric', 'min:0'],
            'payments.*.tendered_amount' => ['nullable', 'numeric', 'min:0'],
            'payments.*.change_amount' => ['nullable', 'numeric', 'min:0'],
            'payments.*.reference_number' => ['nullable', 'string', 'max:120'],
            'payments.*.notes' => ['nullable', 'string', 'max:500'],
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
            'items.required' => 'Transaksi harus memiliki minimal satu item.',
            'items.min' => 'Transaksi harus memiliki minimal satu item.',
            'items.*.product_id.required' => 'Produk pada item wajib dipilih.',
            'items.*.product_id.uuid' => 'ID produk tidak valid.',
            'items.*.qty.required' => 'Jumlah item wajib diisi.',
            'items.*.qty.min' => 'Jumlah item minimal 1.',
            'payments.required' => 'Pembayaran wajib diisi.',
            'payments.min' => 'Minimal satu pembayaran diperlukan.',
            'payments.*.method.in' => 'Metode pembayaran tidak dikenal.',
            'payments.*.amount.required' => 'Nominal pembayaran wajib diisi.',
        ];
    }
}

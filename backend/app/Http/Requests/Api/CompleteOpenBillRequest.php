<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class CompleteOpenBillRequest extends FormRequest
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
            'user_id' => ['nullable', 'integer', 'min:1'],
            'cashier_name' => ['nullable', 'string', 'max:120'],
            'transaction_number' => ['nullable', 'string', 'max:40'],
            'occurred_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],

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
            'payments.required' => 'Pembayaran wajib diisi.',
            'payments.min' => 'Minimal satu pembayaran diperlukan.',
            'payments.*.method.in' => 'Metode pembayaran tidak dikenal.',
        ];
    }
}

<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class ProductSearchRequest extends FormRequest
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
            'store_id' => ['required', 'uuid'],
            'q' => ['nullable', 'string', 'max:100'],
            'barcode' => ['nullable', 'string', 'max:64'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:50'],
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
            'q.max' => 'Kata kunci pencarian maksimal 100 karakter.',
            'barcode.max' => 'Barcode maksimal 64 karakter.',
            'limit.integer' => 'Batas hasil harus berupa angka.',
            'limit.min' => 'Batas hasil minimal 1.',
            'limit.max' => 'Batas hasil maksimal 50.',
        ];
    }
}

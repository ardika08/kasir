<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSupplierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name')) {
            $this->merge(['name' => trim((string) $this->input('name'))]);
        }

        if ($this->has('contact') && $this->input('contact') !== null) {
            $this->merge(['contact' => trim((string) $this->input('contact'))]);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        $supplier = $this->route('supplier');
        $supplierId = $supplier instanceof \App\Models\Supplier ? $supplier->id : $supplier;

        return [
            'store_id' => ['nullable', 'uuid'],
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:100',
                Rule::unique('suppliers', 'name')
                    ->where(fn ($query) => $query->where('store_id', app(\App\Support\StoreContext::class)->id()))
                    ->ignore($supplierId),
            ],
            'contact' => ['sometimes', 'nullable', 'string', 'max:40'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:300'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama supplier wajib diisi.',
            'name.unique' => 'Nama supplier sudah digunakan di toko ini.',
            'contact.max' => 'Kontak maksimal 40 karakter.',
            'notes.max' => 'Catatan maksimal 300 karakter.',
        ];
    }
}

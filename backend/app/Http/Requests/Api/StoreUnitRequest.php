<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUnitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'abbreviation' => strtolower(trim((string) $this->input('abbreviation'))),
        ]);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $storeId = $this->user()?->store_id;

        return [
            'name' => [
                'required',
                'string',
                'max:40',
                Rule::unique('units', 'name')->where(fn ($query) => $query->where('store_id', $storeId)),
            ],
            'abbreviation' => [
                'required',
                'string',
                'max:10',
                'regex:/^[a-z0-9]+$/',
                Rule::unique('units', 'abbreviation')->where(fn ($query) => $query->where('store_id', $storeId)),
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama satuan wajib diisi.',
            'name.max' => 'Nama satuan maksimal 40 karakter.',
            'name.unique' => 'Nama satuan sudah digunakan.',
            'abbreviation.required' => 'Singkatan satuan wajib diisi.',
            'abbreviation.max' => 'Singkatan maksimal 10 karakter.',
            'abbreviation.regex' => 'Singkatan hanya boleh huruf dan angka, tanpa spasi.',
            'abbreviation.unique' => 'Singkatan satuan sudah digunakan.',
        ];
    }
}

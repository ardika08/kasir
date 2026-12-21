<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUnitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('abbreviation')) {
            $this->merge([
                'abbreviation' => strtolower(trim((string) $this->input('abbreviation'))),
            ]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $storeId = $this->user()?->store_id;
        $unit = $this->route('unit');
        $unitId = $unit instanceof \App\Models\Unit ? $unit->id : $unit;

        return [
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:40',
                Rule::unique('units', 'name')
                    ->where(fn ($query) => $query->where('store_id', $storeId))
                    ->ignore($unitId),
            ],
            'abbreviation' => [
                'sometimes',
                'required',
                'string',
                'max:10',
                'regex:/^[a-z0-9]+$/',
                Rule::unique('units', 'abbreviation')
                    ->where(fn ($query) => $query->where('store_id', $storeId))
                    ->ignore($unitId),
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
            'name.unique' => 'Nama satuan sudah digunakan.',
            'abbreviation.required' => 'Singkatan satuan wajib diisi.',
            'abbreviation.regex' => 'Singkatan hanya boleh huruf dan angka, tanpa spasi.',
            'abbreviation.unique' => 'Singkatan satuan sudah digunakan.',
        ];
    }
}

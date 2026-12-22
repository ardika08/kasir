<?php

namespace App\Http\Requests\Api;

use App\Models\Category;
use App\Services\Catalog\CategoryService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('name'))) {
            $this->merge(['name' => trim($this->input('name'))]);
        }
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            if ($validator->errors()->has('name')) {
                return;
            }

            $category = $this->route('category');
            $ignoreId = $category instanceof Category ? $category->id : null;
            $name = $this->input('name');

            if (is_string($name) && app(CategoryService::class)->nameTaken(
                (string) $this->user()->store_id,
                $name,
                $ignoreId,
            )) {
                $validator->errors()->add('name', 'Nama kategori sudah digunakan.');
            }
        });
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:'.Category::MAX_NAME_LENGTH],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:100000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama kategori wajib diisi.',
            'name.max' => 'Nama kategori maksimal 40 karakter.',
            'sort_order.integer' => 'Urutan kategori harus berupa angka.',
        ];
    }
}

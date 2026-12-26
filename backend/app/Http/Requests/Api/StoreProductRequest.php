<?php

namespace App\Http\Requests\Api;

use App\Models\Unit;
use App\Support\Quantity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreProductRequest extends FormRequest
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
            $unitId = $this->input('unit_id');
            $unit = is_string($unitId)
                ? Unit::query()->where('store_id', $storeId)->whereKey($unitId)->value('abbreviation')
                : null;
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

        return [
            'store_id' => ['nullable', 'uuid'],
            'name' => ['required', 'string', 'max:160'],
            'sku' => [
                'nullable',
                'string',
                'max:64',
                Rule::unique('products', 'sku')->where(
                    fn ($query) => $query->where('store_id', $storeId),
                ),
            ],
            'barcode' => [
                'nullable',
                'string',
                'max:64',
                Rule::unique('products', 'barcode')->where(
                    fn ($query) => $query->where('store_id', $storeId),
                ),
            ],
            'unit_id' => [
                'nullable',
                'uuid',
                Rule::exists('units', 'id')->where(fn ($query) => $query->where('store_id', $storeId)),
            ],
            'category_id' => ['nullable', 'uuid', self::categoryBelongsToStore($storeId)],
            'category' => ['nullable', 'string', 'max:40'],
            'supplier_id' => [
                'nullable',
                'uuid',
                Rule::exists('suppliers', 'id')->where(
                    fn ($query) => $query
                        ->where('store_id', $storeId)
                        ->whereNull('deleted_at'),
                ),
            ],
            'price' => ['required', 'numeric', 'min:0'],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'stock' => ['nullable', 'numeric', 'min:0'],
            'min_stock' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
            'is_sample' => ['nullable', 'boolean'],
            'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            ...self::modifierGroupRules(),
        ];
    }

    /**
     * modifier_group_ids opsional: absen/null = tidak diubah, [] = lepas semua.
     * Kepemilikan toko diperiksa di ModifierGroupService sebelum produk disimpan.
     *
     * @return array<string, array<int, mixed>>
     */
    public static function modifierGroupRules(): array
    {
        return [
            'modifier_group_ids' => [
                'sometimes',
                'nullable',
                'array',
                'max:'.\App\Models\ModifierGroup::MAX_GROUPS_PER_PRODUCT,
            ],
            'modifier_group_ids.*' => ['uuid', 'distinct'],
        ];
    }

    /**
     * category_id harus kategori milik toko ini. Kategori toko lain mendapat
     * pesan yang sama dengan kategori yang tidak ada.
     */
    public static function categoryBelongsToStore(?string $storeId): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($storeId) {
            if (! is_string($value) || $value === '') {
                return;
            }

            if (! \App\Support\CategorySchema::ready()) {
                $fail('Fitur kategori belum siap di server.');

                return;
            }

            if ($storeId === null || app(\App\Services\Catalog\CategoryService::class)->findForStore($storeId, $value) === null) {
                $fail('Kategori tidak ditemukan pada toko ini.');
            }
        };
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama produk wajib diisi.',
            'name.max' => 'Nama produk maksimal 160 karakter.',
            'sku.unique' => 'SKU sudah digunakan di toko ini.',
            'barcode.unique' => 'Barcode sudah digunakan di toko ini.',
            'unit_id.exists' => 'Satuan tidak ditemukan.',
            'supplier_id.exists' => 'Supplier tidak ditemukan pada toko ini.',
            'price.required' => 'Harga jual wajib diisi.',
            'price.min' => 'Harga jual tidak boleh negatif.',
            'photo.image' => 'Foto harus berupa gambar.',
            'photo.mimes' => 'Format foto harus JPG, PNG, atau WEBP.',
            'photo.max' => 'Ukuran foto maksimal 2 MB.',
            ...self::modifierGroupMessages(),
        ];
    }

    /**
     * @return array<string, string>
     */
    public static function modifierGroupMessages(): array
    {
        return [
            'modifier_group_ids.array' => 'Daftar grup pilihan tidak valid.',
            'modifier_group_ids.max' => 'Satu produk maksimal memiliki '.\App\Models\ModifierGroup::MAX_GROUPS_PER_PRODUCT.' grup pilihan.',
            'modifier_group_ids.*.uuid' => 'ID grup pilihan tidak valid.',
            'modifier_group_ids.*.distinct' => 'Grup pilihan tidak boleh dipilih lebih dari sekali.',
        ];
    }
}

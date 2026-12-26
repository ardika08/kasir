<?php

namespace App\Http\Requests\Api;

use App\Models\ModifierGroup;
use App\Services\Catalog\ModifierGroupService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreModifierGroupRequest extends FormRequest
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
            $group = $this->route('group');
            $current = $group instanceof ModifierGroup ? $group : null;
            $service = app(ModifierGroupService::class);

            $name = $this->input('name');
            if (! $validator->errors()->has('name') && is_string($name) && $service->nameTaken(
                (string) $this->user()->store_id,
                $name,
                $current?->id,
            )) {
                $validator->errors()->add('name', 'Nama grup pilihan sudah digunakan.');
            }

            if ($validator->errors()->has('min_select') || $validator->errors()->has('max_select')) {
                return;
            }

            $min = $this->has('min_select') ? $this->input('min_select') : ($current?->min_select ?? 0);
            $max = $this->has('max_select') ? $this->input('max_select') : ($current?->max_select ?? 1);

            if (is_numeric($min) && is_numeric($max) && (int) $min > (int) $max) {
                $validator->errors()->add('min_select', 'Minimal pilihan tidak boleh lebih dari maksimal pilihan.');

                return;
            }

            // Grup wajib pilih N tidak boleh disimpan dengan opsi kurang dari N,
            // karena produknya tidak akan pernah bisa dijual. Hanya REST; sinkron
            // offline tidak menolak agar antrean tidak macet.
            $options = $this->input('options');
            if (is_array($options) && is_numeric($min) && (int) $min > count($options)) {
                $validator->errors()->add(
                    'min_select',
                    'Minimal pilihan ('.(int) $min.') tidak boleh lebih dari jumlah opsi ('.count($options).').',
                );
            }
        });
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:'.ModifierGroup::MAX_NAME_LENGTH],
            ...self::sharedRules(),
        ];
    }

    /**
     * Aturan bersama create/update. Batas min/max memakai MAX_OPTIONS_PER_GROUP
     * karena tidak mungkin memilih lebih banyak dari jumlah opsi maksimal.
     *
     * @return array<string, array<int, mixed>>
     */
    public static function sharedRules(string $prefix = '', bool $requireOptionId = false): array
    {
        $maxOptions = ModifierGroup::MAX_OPTIONS_PER_GROUP;

        return [
            "{$prefix}min_select" => ['sometimes', 'nullable', 'integer', 'min:0', "max:{$maxOptions}"],
            "{$prefix}max_select" => ['sometimes', 'nullable', 'integer', 'min:1', "max:{$maxOptions}"],
            "{$prefix}sort_order" => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000'],
            "{$prefix}is_sample" => ['sometimes', 'nullable', 'boolean'],
            "{$prefix}options" => ['sometimes', 'array', "max:{$maxOptions}"],
            "{$prefix}options.*.id" => [$requireOptionId ? 'required' : 'nullable', 'uuid', 'distinct'],
            "{$prefix}options.*.name" => ['required', 'string', 'max:'.ModifierGroup::MAX_NAME_LENGTH],
            "{$prefix}options.*.price" => ['nullable', 'numeric', 'min:0', 'max:100000000'],
            "{$prefix}options.*.is_available" => ['nullable', 'boolean'],
            "{$prefix}options.*.sort_order" => ['nullable', 'integer', 'min:0', 'max:100000'],
            "{$prefix}product_ids" => ['sometimes', 'nullable', 'array', 'max:1000'],
            "{$prefix}product_ids.*" => ['uuid', 'distinct'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return self::sharedMessages();
    }

    /**
     * @return array<string, string>
     */
    public static function sharedMessages(string $prefix = ''): array
    {
        $max = ModifierGroup::MAX_OPTIONS_PER_GROUP;

        return [
            "{$prefix}name.required" => 'Nama grup pilihan wajib diisi.',
            "{$prefix}name.max" => 'Nama grup pilihan maksimal 80 karakter.',
            "{$prefix}min_select.integer" => 'Minimal pilihan harus berupa angka.',
            "{$prefix}min_select.min" => 'Minimal pilihan tidak boleh negatif.',
            "{$prefix}min_select.max" => "Minimal pilihan maksimal {$max}.",
            "{$prefix}max_select.integer" => 'Maksimal pilihan harus berupa angka.',
            "{$prefix}max_select.min" => 'Maksimal pilihan minimal 1.',
            "{$prefix}max_select.max" => "Maksimal pilihan tidak boleh lebih dari {$max}.",
            "{$prefix}options.max" => "Satu grup maksimal memiliki {$max} opsi.",
            "{$prefix}options.*.name.required" => 'Nama opsi wajib diisi.',
            "{$prefix}options.*.name.max" => 'Nama opsi maksimal 80 karakter.',
            "{$prefix}options.*.price.numeric" => 'Harga opsi harus berupa angka.',
            "{$prefix}options.*.price.min" => 'Harga opsi tidak boleh negatif.',
            "{$prefix}options.*.id.distinct" => 'ID opsi tidak boleh ganda.',
            "{$prefix}product_ids.*.distinct" => 'Produk tidak boleh dipilih lebih dari sekali.',
        ];
    }
}

<?php

namespace App\Http\Requests\Api;

use App\Models\Product;
use App\Models\Store;
use App\Support\IndonesianPhone;
use App\Support\Quantity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Validator;

class StorePublicOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $items = $this->input('items');

            if (! is_array($items)) {
                return;
            }

            $slug = $this->route('slug');
            $store = is_string($slug)
                ? Store::query()->where('catalog_slug', $slug)->first()
                : null;

            $productIds = collect($items)
                ->pluck('product_id')
                ->filter(fn ($id) => is_string($id) && Str::isUuid($id))
                ->all();

            $products = Product::query()
                ->with('unit:id,abbreviation')
                ->when($store !== null, fn ($query) => $query->where('store_id', $store->id))
                ->whereIn('id', $productIds)
                ->get()
                ->keyBy('id');

            foreach ($items as $index => $item) {
                if (! is_array($item) || ! array_key_exists('qty', $item)) {
                    continue;
                }

                if ($validator->errors()->has("items.{$index}.qty")) {
                    continue;
                }

                $product = $products->get($item['product_id'] ?? '');
                $unit = $product?->unit?->abbreviation;
                $error = Quantity::positiveError(
                    $item['qty'],
                    is_string($unit) ? $unit : null,
                    'Jumlah item',
                    10000.0,
                );

                if ($error !== null) {
                    $validator->errors()->add("items.{$index}.qty", $error);
                }
            }
        });
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'id' => ['nullable', 'uuid'],
            'buyer_name' => ['required', 'string', 'max:100'],
            'buyer_phone' => [
                'required',
                'string',
                'max:30',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (! IndonesianPhone::isValid($value)) {
                        $fail('Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.');
                    }
                },
            ],
            'notes' => ['nullable', 'string', 'max:500'],
            'source' => ['nullable', 'in:catalog,whatsapp'],

            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.product_id' => ['required', 'uuid', 'distinct'],
            'items.*.qty' => ['required', 'numeric', 'gt:0', 'max:10000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'buyer_name.required' => 'Nama pembeli wajib diisi.',
            'buyer_phone.required' => 'Nomor WhatsApp pembeli wajib diisi.',
            'buyer_phone.max' => 'Nomor WhatsApp maksimal 30 karakter.',
            'buyer_name.max' => 'Nama pembeli maksimal 100 karakter.',
            'notes.max' => 'Catatan maksimal 500 karakter.',
            'items.required' => 'Pesanan harus memiliki minimal satu item.',
            'items.min' => 'Pesanan harus memiliki minimal satu item.',
            'items.*.product_id.required' => 'Produk pada item wajib dipilih.',
            'items.*.product_id.uuid' => 'ID produk tidak valid.',
            'items.*.product_id.distinct' => 'Produk tidak boleh dipilih lebih dari sekali.',
            'items.*.qty.required' => 'Jumlah item wajib diisi.',
            'items.*.qty.numeric' => 'Jumlah item harus berupa angka.',
            'items.*.qty.gt' => 'Jumlah item minimal 0,001.',
        ];
    }
}

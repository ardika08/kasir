<?php

namespace App\Http\Requests\Api;

use App\Models\Product;
use App\Support\Quantity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreStockMovementRequest extends FormRequest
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
            'store_id' => ['nullable', 'uuid'],
            'user_id' => ['nullable', 'integer', 'min:1'],
            'type' => ['required', 'in:restock,adjustment'],
            'quantity' => ['required', 'numeric', 'not_in:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'occurred_at' => ['nullable', 'date'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $product = $this->route('product');
            if (is_string($product)) {
                $product = Product::query()->with('unit:id,abbreviation')->find($product);
            }
            $unit = $product instanceof Product ? $product->unit?->abbreviation : null;
            $quantity = $this->input('quantity');

            if ($quantity !== null && ! $validator->errors()->has('quantity')) {
                $error = Quantity::movementError($quantity, is_string($unit) ? $unit : null);

                if ($error !== null) {
                    $validator->errors()->add('quantity', $error);
                }
            }

            if ($this->input('type') === 'restock' && is_numeric($quantity) && (float) $quantity <= 0) {
                $validator->errors()->add(
                    'quantity',
                    'Jumlah penambahan stok harus lebih dari 0.',
                );
            }
        });
    }
}

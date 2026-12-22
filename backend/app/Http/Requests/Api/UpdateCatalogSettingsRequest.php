<?php

namespace App\Http\Requests\Api;

use App\Support\IndonesianPhone;
use Illuminate\Foundation\Http\FormRequest;

class UpdateCatalogSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    protected function prepareForValidation(): void
    {
        if (! $this->has('whatsapp_number')) {
            return;
        }

        $raw = $this->input('whatsapp_number');

        if (! is_string($raw)) {
            return;
        }

        $trimmed = trim($raw);

        if ($trimmed === '') {
            $this->merge(['whatsapp_number' => null]);

            return;
        }

        // Biarkan nilai berisi huruf/simbol lain apa adanya agar ditolak validasi.
        if (preg_match('/^[0-9+\s\-\.]+$/', $trimmed) !== 1) {
            return;
        }

        $digits = preg_replace('/\D+/', '', $trimmed);

        if (! is_string($digits) || $digits === '') {
            return;
        }

        if (str_starts_with($digits, '62')) {
            $digits = '0'.substr($digits, 2);
        } elseif (str_starts_with($digits, '8')) {
            $digits = '0'.$digits;
        }

        $this->merge(['whatsapp_number' => $digits]);
    }

    public function rules(): array
    {
        return [
            'store_id' => ['required', 'uuid', 'exists:stores,id'],
            'is_active' => ['required', 'boolean'],
            'whatsapp_number' => [
                'nullable',
                'string',
                'max:30',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value !== null && ! IndonesianPhone::isValid($value)) {
                        $fail('Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.');
                    }
                },
            ],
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
            'store_id.exists' => 'Toko tidak ditemukan.',
            'is_active.required' => 'Status katalog wajib diisi.',
            'is_active.boolean' => 'Status katalog tidak valid.',
        ];
    }
}

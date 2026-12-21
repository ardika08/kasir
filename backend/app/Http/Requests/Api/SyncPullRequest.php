<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

class SyncPullRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'store_id' => ['required', 'uuid'],
            'since' => [
                'nullable',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (! is_string($value) || trim($value) === '') {
                        $fail('Cursor sinkronisasi tidak valid.');

                        return;
                    }

                    if (str_contains($value, '|')) {
                        [$timestamp, $id] = explode('|', $value, 2);
                        try {
                            Carbon::parse($timestamp);
                        } catch (\Throwable) {
                            $fail('Cursor sinkronisasi tidak valid.');

                            return;
                        }
                        if (! Str::isUuid($id)) {
                            $fail('Cursor sinkronisasi tidak valid.');
                        }

                        return;
                    }

                    try {
                        Carbon::parse($value);
                    } catch (\Throwable) {
                        $fail('Cursor sinkronisasi tidak valid.');
                    }
                },
            ],
            'limit' => ['nullable', 'integer', 'min:1', 'max:500'],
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
            'since.date' => 'Cursor sinkronisasi tidak valid.',
            'limit.min' => 'Batas data minimal 1.',
            'limit.max' => 'Batas data maksimal 500.',
        ];
    }
}

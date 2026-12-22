<?php

namespace App\Http\Requests\Api;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class ReportPeriodRequest extends FormRequest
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
            'store_id' => ['required', 'uuid'],
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:50'],
            'sort' => ['nullable', 'string', 'in:qty,net_sales'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $from = CarbonImmutable::parse($this->input('from'));
            $to = CarbonImmutable::parse($this->input('to'));

            if ($from->diffInDays($to) > 365) {
                $validator->errors()->add(
                    'to',
                    'Rentang laporan maksimal 1 tahun (366 hari).',
                );
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'store_id.required' => 'Toko wajib dipilih.',
            'store_id.uuid' => 'ID toko tidak valid.',
            'from.required' => 'Tanggal mulai wajib diisi.',
            'from.date' => 'Tanggal mulai tidak valid.',
            'to.required' => 'Tanggal akhir wajib diisi.',
            'to.date' => 'Tanggal akhir tidak valid.',
            'to.after_or_equal' => 'Tanggal akhir tidak boleh lebih awal dari tanggal mulai.',
            'limit.min' => 'Batas produk minimal 1.',
            'limit.max' => 'Batas produk maksimal 50.',
            'sort.in' => 'Urutan produk tidak dikenal.',
        ];
    }
}

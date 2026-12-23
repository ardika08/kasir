<?php

namespace App\Http\Requests\Api;

use App\Models\User;
use App\Rules\Turnstile;
use Illuminate\Foundation\Http\FormRequest;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('email')) {
            $this->merge(['email' => strtolower(trim((string) $this->input('email')))]);
        }
        if (is_string($this->input('name'))) {
            $this->merge(['name' => trim((string) $this->input('name'))]);
        }
        if (is_string($this->input('store_name'))) {
            $this->merge(['store_name' => trim((string) $this->input('store_name'))]);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100'],
            'store_name' => ['required', 'string', 'max:60'],
            'email' => [
                'required',
                'string',
                'email',
                'max:255',
                // Unik global tanpa peduli huruf besar/kecil (SQLite membandingkan
                // case-sensitive, dan data lama bisa saja tersimpan tidak lowercase).
                function (string $attribute, mixed $value, \Closure $fail): void {
                    $exists = User::query()
                        ->whereRaw('lower(email) = ?', [strtolower(trim((string) $value))])
                        ->exists();

                    if ($exists) {
                        $fail('Email sudah terdaftar. Gunakan email lain atau masuk ke akun Anda.');
                    }
                },
            ],
            'password' => ['required', 'string', 'min:8', 'max:255', 'confirmed'],
            'password_confirmation' => ['required', 'string', 'max:255'],
            // Honeypot: manusia tidak melihat kolom ini; bot yang mengisinya ditolak.
            'website' => ['prohibited'],
            // Cloudflare Turnstile; dilewati bila TURNSTILE_SECRET_KEY kosong.
            'cf_turnstile_token' => [new Turnstile],
            'device_name' => ['nullable', 'string', 'max:100'],
            'device_id' => ['nullable', 'string', 'max:100'],
            'device_type' => ['nullable', 'string', 'in:desktop,tablet,phone,printer'],
            'device_os' => ['nullable', 'string', 'max:100'],
            'device_browser' => ['nullable', 'string', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama pemilik wajib diisi.',
            'name.max' => 'Nama pemilik maksimal 100 karakter.',
            'store_name.required' => 'Nama toko wajib diisi.',
            'store_name.max' => 'Nama toko maksimal 60 karakter.',
            'email.required' => 'Email wajib diisi.',
            'email.email' => 'Format email tidak valid.',
            'email.max' => 'Email maksimal 255 karakter.',
            'password.required' => 'Kata sandi wajib diisi.',
            'password.min' => 'Kata sandi minimal 8 karakter.',
            'password.max' => 'Kata sandi maksimal 255 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi tidak cocok.',
            'password_confirmation.required' => 'Konfirmasi kata sandi wajib diisi.',
            'website.prohibited' => 'Pendaftaran tidak dapat diproses.',
        ];
    }
}

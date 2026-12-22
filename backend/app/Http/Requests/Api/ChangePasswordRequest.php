<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Validator;

class ChangePasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $user = $this->user();
            $current = $this->input('current_password');
            $new = $this->input('password');

            if (
                $user !== null
                && is_string($current)
                && ! $validator->errors()->has('current_password')
                && ! Hash::check($current, (string) $user->password)
            ) {
                $validator->errors()->add('current_password', 'Kata sandi saat ini salah.');
            }

            if (
                $user !== null
                && is_string($new)
                && ! $validator->errors()->has('password')
                && Hash::check($new, (string) $user->password)
            ) {
                $validator->errors()->add('password', 'Kata sandi baru tidak boleh sama dengan kata sandi saat ini.');
            }
        });
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'current_password' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'max:255', 'confirmed'],
            'password_confirmation' => ['required', 'string', 'max:255'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'current_password.required' => 'Kata sandi saat ini wajib diisi.',
            'password.required' => 'Kata sandi baru wajib diisi.',
            'password.min' => 'Kata sandi baru minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi baru tidak cocok.',
            'password_confirmation.required' => 'Konfirmasi kata sandi baru wajib diisi.',
        ];
    }
}

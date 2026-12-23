<?php

namespace App\Rules;

use App\Services\Security\TurnstileVerifier;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Aturan validasi untuk field `cf_turnstile_token` di form auth publik.
 *
 * Implicit: tetap dijalankan walau field tidak dikirim, sehingga token wajib
 * ada begitu TURNSTILE_SECRET_KEY diisi. Tanpa secret, aturan selalu lolos.
 */
class Turnstile implements ValidationRule
{
    public const MESSAGE = 'Verifikasi anti-bot gagal. Muat ulang lalu coba lagi.';

    public bool $implicit = true;

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $verifier = app(TurnstileVerifier::class);

        if (! $verifier->enabled()) {
            return;
        }

        if (! $verifier->verify($value, request()->ip())) {
            $fail(self::MESSAGE);
        }
    }
}

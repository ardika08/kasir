<?php

namespace App\Services\Security;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Verifikasi token Cloudflare Turnstile di sisi server.
 *
 * Bila TURNSTILE_SECRET_KEY kosong (development/test), verifikasi dilewati.
 * Bila terisi, token diverifikasi ke siteverify; gagal jaringan dianggap gagal
 * (fail-closed) agar bot tidak lolos saat Cloudflare tidak terjangkau.
 */
class TurnstileVerifier
{
    public const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

    /** Panjang maksimum token menurut dokumentasi Cloudflare. */
    private const MAX_TOKEN_LENGTH = 2048;

    public function enabled(): bool
    {
        return $this->secret() !== '';
    }

    public function verify(mixed $token, ?string $remoteIp = null): bool
    {
        if (! $this->enabled()) {
            return true;
        }

        if (! is_string($token) || trim($token) === '' || strlen($token) > self::MAX_TOKEN_LENGTH) {
            return false;
        }

        $payload = [
            'secret' => $this->secret(),
            'response' => $token,
        ];

        if (is_string($remoteIp) && $remoteIp !== '') {
            $payload['remoteip'] = $remoteIp;
        }

        $timeout = max(1, (int) config('services.turnstile.timeout', 5));

        try {
            $response = Http::asForm()
                ->acceptJson()
                ->connectTimeout($timeout)
                ->timeout($timeout)
                ->post(self::VERIFY_URL, $payload);
        } catch (Throwable $exception) {
            Log::warning('Turnstile siteverify tidak terjangkau.', ['error' => $exception->getMessage()]);

            return false;
        }

        if (! $response->successful()) {
            Log::warning('Turnstile siteverify membalas status tidak sukses.', ['status' => $response->status()]);

            return false;
        }

        return $response->json('success') === true;
    }

    private function secret(): string
    {
        return trim((string) config('services.turnstile.secret_key', ''));
    }
}

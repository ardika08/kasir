<?php

namespace App\Support;

use Illuminate\Support\Carbon;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Masa berlaku token Sanctum dengan perpanjangan geser (sliding expiry).
 *
 * Token disimpan dengan kolom expires_at (bukan config sanctum.expiration
 * yang berbasis created_at) supaya token lama tanpa expires_at tetap hidup:
 * token lama diadopsi dan diberi masa berlaku mulai dari aktivitas pertama
 * setelah pembaruan ini, bukan dihitung mundur dari tanggal pembuatannya.
 */
class TokenLifetime
{
    public function days(): int
    {
        return max(1, (int) config('sanctum.token_expiration_days', 30));
    }

    public function expiresAt(): Carbon
    {
        return now()->addDays($this->days());
    }

    /**
     * Perpanjang token saat sisa masa berlakunya tinggal sedikit (atau token
     * lama belum punya expires_at). Aktif dimaknai ada request terautentikasi,
     * termasuk sync latar belakang tiap 15 detik saat aplikasi online.
     */
    public function renewIfNeeded(PersonalAccessToken $token): bool
    {
        $now = now();
        $expiresAt = $token->expires_at;

        if ($expiresAt === null) {
            $this->saveExpiry($token, $now->copy()->addDays($this->days()));

            return true;
        }

        $renewWindowStart = $now->copy()->addDays(max(1, (int) floor($this->days() / 3)));

        if ($expiresAt->lte($renewWindowStart)) {
            $this->saveExpiry($token, $now->copy()->addDays($this->days()));

            return true;
        }

        return false;
    }

    private function saveExpiry(PersonalAccessToken $token, Carbon $expiresAt): void
    {
        $token->forceFill(['expires_at' => $expiresAt])->save();
    }
}

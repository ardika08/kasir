<?php

$frontendUrl = trim((string) (explode(',', (string) env('FRONTEND_URL', 'http://localhost:5173'))[0] ?? ''));
$frontendUrl = rtrim($frontendUrl, '/');

if ($frontendUrl === '') {
    $frontendUrl = 'http://localhost:5173';
}

$apiPublicUrl = rtrim(trim((string) env('API_PUBLIC_URL', '')), '/');

return [
    // Alamat frontend untuk tautan email (verifikasi & atur ulang kata sandi).
    'frontend_url' => $frontendUrl,
    // Origin publik tempat browser bisa membuka /api/... (tautan verifikasi email).
    // Default = FRONTEND_URL, dengan asumsi /api diproksikan ke Laravel (seperti Vite dev).
    'api_public_url' => $apiPublicUrl !== '' ? $apiPublicUrl : $frontendUrl,
    'email_verification' => [
        // Masa berlaku tautan verifikasi email (jam).
        'expire_hours' => max(1, (int) env('EMAIL_VERIFY_EXPIRE_HOURS', 24)),
    ],
    'rate_limits' => [
        // Batas umum seluruh API terautentikasi, per pengguna + perangkat.
        'api_per_minute' => max(1, (int) env('API_RATE_LIMIT_PER_MINUTE', 300)),
        // Sync push/pull dilonggarkan agar antrean offline panjang cepat terkirim.
        'api_sync_per_minute' => max(1, (int) env('API_SYNC_RATE_LIMIT_PER_MINUTE', 600)),
        // Endpoint berat: ekspor laporan dan unggah foto produk.
        'api_heavy_per_minute' => max(1, (int) env('API_HEAVY_RATE_LIMIT_PER_MINUTE', 10)),
        // Percobaan ganti kata sandi sendiri per pengguna.
        'password_change_per_minute' => max(1, (int) env('PASSWORD_CHANGE_RATE_LIMIT_PER_MINUTE', 5)),
        // Anti-penyalahgunaan endpoint publik auth (per jam, kecuali disebut lain).
        'register_per_hour' => max(1, (int) env('REGISTER_RATE_LIMIT_PER_HOUR', 5)),
        'forgot_password_per_hour' => max(1, (int) env('FORGOT_PASSWORD_RATE_LIMIT_PER_HOUR', 5)),
        'forgot_password_per_email_per_hour' => max(1, (int) env('FORGOT_PASSWORD_PER_EMAIL_RATE_LIMIT_PER_HOUR', 3)),
        'reset_password_per_hour' => max(1, (int) env('RESET_PASSWORD_RATE_LIMIT_PER_HOUR', 10)),
        'email_verify_resend_per_hour' => max(1, (int) env('EMAIL_VERIFY_RESEND_RATE_LIMIT_PER_HOUR', 3)),
        'email_verify_per_minute' => max(1, (int) env('EMAIL_VERIFY_RATE_LIMIT_PER_MINUTE', 30)),
    ],
];

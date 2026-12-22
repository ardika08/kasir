<?php

return [
    'rate_limits' => [
        // Batas umum seluruh API terautentikasi, per pengguna + perangkat.
        'api_per_minute' => max(1, (int) env('API_RATE_LIMIT_PER_MINUTE', 300)),
        // Sync push/pull dilonggarkan agar antrean offline panjang cepat terkirim.
        'api_sync_per_minute' => max(1, (int) env('API_SYNC_RATE_LIMIT_PER_MINUTE', 600)),
        // Endpoint berat: ekspor laporan dan unggah foto produk.
        'api_heavy_per_minute' => max(1, (int) env('API_HEAVY_RATE_LIMIT_PER_MINUTE', 10)),
        // Percobaan ganti kata sandi sendiri per pengguna.
        'password_change_per_minute' => max(1, (int) env('PASSWORD_CHANGE_RATE_LIMIT_PER_MINUTE', 5)),
    ],
];

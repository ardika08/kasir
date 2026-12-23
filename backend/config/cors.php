<?php

// Production: frontend & /api satu origin (Nginx yang sama), jadi CORS tidak
// dipakai browser. Origin dev localhost hanya diizinkan di luar production;
// origin tambahan (mis. domain lain) lewat FRONTEND_URL dipisah koma.
$allowedOrigins = env('APP_ENV') === 'production' ? [] : [
    'http://localhost:5199',
    'http://127.0.0.1:5199',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
];

$frontendUrl = env('FRONTEND_URL');
if (is_string($frontendUrl) && trim($frontendUrl) !== '') {
    foreach (explode(',', $frontendUrl) as $origin) {
        $origin = trim($origin);
        if ($origin !== '' && ! in_array($origin, $allowedOrigins, true)) {
            $allowedOrigins[] = $origin;
        }
    }
}

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => $allowedOrigins,

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,
];

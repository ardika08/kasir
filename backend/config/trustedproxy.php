<?php

/*
|--------------------------------------------------------------------------
| Trusted proxies (Cloudflare -> Nginx -> PHP-FPM)
|--------------------------------------------------------------------------
|
| Dibaca otomatis oleh middleware TrustProxies bawaan Laravel lewat
| config('trustedproxy.proxies'). Hanya proxy yang terpercaya yang boleh
| menentukan IP klien (X-Forwarded-For) dan skema HTTPS (X-Forwarded-Proto),
| sehingga $request->ip() dan rate limiter memakai IP pengunjung asli.
|
| TRUSTED_PROXIES:
|   (kosong)      tidak ada proxy dipercaya (default aman; IP = REMOTE_ADDR).
|   cloudflare    rentang IP resmi Cloudflare (https://www.cloudflare.com/ips/).
|   *             percayai pemanggil langsung. HANYA bila port 80/443 origin
|                 difirewall agar cuma bisa diakses Cloudflare/Nginx lokal.
|   daftar IP/CIDR dipisah koma, boleh digabung: "cloudflare,127.0.0.1".
|
| Catatan: bila Nginx sudah memakai modul real_ip (set_real_ip_from +
| real_ip_header CF-Connecting-IP), REMOTE_ADDR sudah IP klien; nilai ini
| tetap aman karena IP klien tidak ada di daftar proxy.
*/

$cloudflare = [
    // IPv4
    '173.245.48.0/20',
    '103.21.244.0/22',
    '103.22.200.0/22',
    '103.31.4.0/22',
    '141.101.64.0/18',
    '108.162.192.0/18',
    '190.93.240.0/20',
    '188.114.96.0/20',
    '197.234.240.0/22',
    '198.41.128.0/17',
    '162.158.0.0/15',
    '104.16.0.0/13',
    '104.24.0.0/14',
    '172.64.0.0/13',
    '131.0.72.0/22',
    // IPv6
    '2400:cb00::/32',
    '2606:4700::/32',
    '2803:f800::/32',
    '2405:b500::/32',
    '2405:8100::/32',
    '2a06:98c0::/29',
    '2c0f:f248::/32',
];

$raw = trim((string) env('TRUSTED_PROXIES', ''));

if ($raw === '') {
    $proxies = null;
} elseif ($raw === '*' || $raw === '**') {
    $proxies = $raw;
} else {
    $proxies = [];

    foreach (explode(',', $raw) as $entry) {
        $entry = trim($entry);

        if ($entry === '') {
            continue;
        }

        if (strtolower($entry) === 'cloudflare') {
            array_push($proxies, ...$cloudflare);

            continue;
        }

        $proxies[] = $entry;
    }

    $proxies = array_values(array_unique($proxies));
}

return [
    'proxies' => $proxies,
];

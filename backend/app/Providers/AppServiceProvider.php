<?php

namespace App\Providers;

use App\Support\StoreContext;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\PersonalAccessToken;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->scoped(StoreContext::class, fn () => new StoreContext);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Di balik Cloudflare/Nginx, semua URL yang dibangkitkan (tautan email,
        // URL foto disk public, redirect) wajib https walau PHP-FPM menerima http.
        if ($this->app->environment('production')) {
            URL::forceScheme('https');
        }

        RateLimiter::for('login', function (Request $request) {
            $email = strtolower(trim((string) $request->input('email')));

            $tooMany = fn (Request $request, array $headers) => response()->json([
                'message' => 'Terlalu banyak percobaan masuk. Coba lagi beberapa saat lagi.',
            ], 429, $headers);

            // Batas per IP mencegah satu alamat mencoba banyak email bergantian.
            return [
                Limit::perMinute(5)->by($email.'|'.$request->ip())->response($tooMany),
                Limit::perMinute(30)->by('ip|'.$request->ip())->response($tooMany),
            ];
        });

        $tooManyCatalog = fn (Request $request, array $headers) => response()->json([
            'message' => 'Terlalu banyak permintaan katalog. Coba lagi beberapa saat lagi.',
        ], 429, $headers);

        RateLimiter::for('public-catalog', function (Request $request) use ($tooManyCatalog) {
            $slug = strtolower(trim((string) $request->route('slug')));

            return Limit::perMinute(60)
                ->by('catalog|'.$slug.'|'.$request->ip())
                ->response($tooManyCatalog);
        });

        $tooManyOrders = fn (Request $request, array $headers) => response()->json([
            'message' => 'Terlalu banyak pesanan dikirim. Coba lagi beberapa saat lagi.',
        ], 429, $headers);

        RateLimiter::for('public-orders', function (Request $request) use ($tooManyOrders) {
            $slug = strtolower(trim((string) $request->route('slug')));

            // Batas per IP + toko: satu pembeli tidak membanjiri toko, toko lain tetap lega.
            return Limit::perMinute(5)
                ->by('orders|'.$slug.'|'.$request->ip())
                ->response($tooManyOrders);
        });

        // Batas seluruh API terautentikasi: per pengguna + perangkat (bukan hanya IP).
        // Endpoint berat lebih ketat; sync push/pull lebih longgar untuk antrean offline.
        RateLimiter::for('api', function (Request $request) {
            $user = $request->user();
            $deviceHeader = trim((string) $request->header('X-Device-Id', ''));
            $token = $user?->currentAccessToken();
            $deviceKey = $deviceHeader !== ''
                ? 'device:'.$deviceHeader
                : ($token instanceof PersonalAccessToken ? 'token:'.$token->getKey() : 'ip:'.$request->ip());
            $identity = $user !== null
                ? 'user:'.$user->getAuthIdentifier().'|'.$deviceKey
                : 'guest|ip:'.$request->ip();

            $routeName = $request->route()?->getName();
            $limits = config('kasirpro.rate_limits');
            $heavyRoutes = ['api.reports.export', 'api.products.photo.store'];

            if (is_string($routeName) && in_array($routeName, ['api.sync.push', 'api.sync.pull'], true)) {
                $max = (int) $limits['api_sync_per_minute'];
                $bucket = 'sync';
                $message = 'Terlalu banyak permintaan sinkronisasi. Coba lagi beberapa saat lagi.';
            } elseif (
                (is_string($routeName) && in_array($routeName, $heavyRoutes, true))
                || $request->hasFile('photo')
            ) {
                $max = (int) $limits['api_heavy_per_minute'];
                $bucket = 'heavy';
                $message = 'Terlalu banyak permintaan untuk unggah foto atau ekspor laporan. Coba lagi beberapa saat lagi.';
            } else {
                $max = (int) $limits['api_per_minute'];
                $bucket = 'general';
                $message = 'Terlalu banyak permintaan. Coba lagi beberapa saat lagi.';
            }

            return Limit::perMinute($max)
                ->by("api|{$bucket}|{$identity}")
                ->response(fn (Request $request, array $headers) => response()->json([
                    'message' => $message,
                ], 429, $headers));
        });

        RateLimiter::for('password-change', function (Request $request) {
            $user = $request->user();
            $key = $user !== null
                ? 'user:'.$user->getAuthIdentifier()
                : 'ip:'.$request->ip();
            $max = (int) config('kasirpro.rate_limits.password_change_per_minute');

            return Limit::perMinute($max)
                ->by('password-change|'.$key)
                ->response(fn (Request $request, array $headers) => response()->json([
                    'message' => 'Terlalu banyak percobaan ganti kata sandi. Coba lagi beberapa saat lagi.',
                ], 429, $headers));
        });

        // Pendaftaran: batasi per IP agar satu alamat tidak membanjiri pembuatan toko.
        RateLimiter::for('register', function (Request $request) {
            $max = (int) config('kasirpro.rate_limits.register_per_hour');

            return Limit::perHour($max)
                ->by('register|'.$request->ip())
                ->response(fn (Request $request, array $headers) => response()->json([
                    'message' => 'Terlalu banyak percobaan pendaftaran. Coba lagi beberapa saat lagi.',
                ], 429, $headers));
        });

        // Lupa sandi: batasi per IP, dan per email (lintas IP) agar kotak masuk korban
        // tidak bisa dibanjiri dari banyak alamat. Batas berlaku sama untuk email
        // terdaftar maupun tidak, jadi tidak membocorkan keberadaan akun.
        RateLimiter::for('forgot-password', function (Request $request) {
            $max = (int) config('kasirpro.rate_limits.forgot_password_per_hour');
            $maxPerEmail = (int) config('kasirpro.rate_limits.forgot_password_per_email_per_hour');
            $email = strtolower(trim((string) $request->input('email')));

            return [
                Limit::perHour($max)
                    ->by('forgot-password|ip:'.$request->ip())
                    ->response(fn (Request $request, array $headers) => response()->json([
                        'message' => 'Terlalu banyak permintaan atur ulang kata sandi. Coba lagi beberapa saat lagi.',
                    ], 429, $headers)),
                Limit::perHour(max(1, $maxPerEmail))
                    ->by('forgot-password|email:'.sha1($email))
                    ->response(fn (Request $request, array $headers) => response()->json([
                        'message' => 'Terlalu banyak permintaan atur ulang kata sandi. Coba lagi beberapa saat lagi.',
                    ], 429, $headers)),
            ];
        });

        RateLimiter::for('reset-password', function (Request $request) {
            $max = (int) config('kasirpro.rate_limits.reset_password_per_hour');

            return Limit::perHour($max)
                ->by('reset-password|'.$request->ip())
                ->response(fn (Request $request, array $headers) => response()->json([
                    'message' => 'Terlalu banyak percobaan atur ulang kata sandi. Coba lagi beberapa saat lagi.',
                ], 429, $headers));
        });

        RateLimiter::for('email-verify', function (Request $request) {
            $max = (int) config('kasirpro.rate_limits.email_verify_per_minute');

            return Limit::perMinute($max)
                ->by('email-verify|'.$request->ip())
                ->response(fn (Request $request, array $headers) => response()->json([
                    'message' => 'Terlalu banyak percobaan verifikasi email. Coba lagi beberapa saat lagi.',
                ], 429, $headers));
        });

        RateLimiter::for('email-verify-resend', function (Request $request) {
            $user = $request->user();
            $key = $user !== null
                ? 'user:'.$user->getAuthIdentifier()
                : 'ip:'.$request->ip();
            $max = (int) config('kasirpro.rate_limits.email_verify_resend_per_hour');

            return Limit::perHour($max)
                ->by('email-verify-resend|'.$key)
                ->response(fn (Request $request, array $headers) => response()->json([
                    'message' => 'Terlalu banyak permintaan kirim ulang email verifikasi. Coba lagi beberapa saat lagi.',
                ], 429, $headers));
        });
    }
}

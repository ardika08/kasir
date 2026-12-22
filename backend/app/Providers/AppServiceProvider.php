<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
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
    }
}

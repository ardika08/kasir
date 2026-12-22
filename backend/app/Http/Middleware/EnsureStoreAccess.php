<?php

namespace App\Http\Middleware;

use App\Support\StoreContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Menentukan toko aktif dari akun yang login dan memvalidasi store_id klien.
 *
 * - store_id opsional. Bila tidak dikirim, toko aktif = toko akun.
 * - Bila dikirim dan berbeda dari toko akun, balas 404 agar keberadaan toko
 *   lain tidak bocor (sama seperti resource toko lain yang 404).
 * - Nilai yang bukan UUID dibiarkan lolos ke validasi FormRequest (422).
 */
class EnsureStoreAccess
{
    public function __construct(private readonly StoreContext $storeContext)
    {
    }

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user === null) {
            return response()->json(['message' => 'Sesi berakhir. Silakan masuk lagi.'], 401);
        }

        if ($user->store_id === null) {
            return response()->json([
                'message' => 'Akun Anda belum terhubung ke toko.',
            ], 403);
        }

        $requested = $request->input('store_id');

        if (is_string($requested)) {
            $requested = trim($requested);

            if ($requested !== '' && Str::isUuid($requested) && $requested !== $user->store_id) {
                return response()->json([
                    'message' => 'Toko tidak ditemukan.',
                ], 404);
            }
        }

        // Konteks ini yang dipakai FormRequest/controller/service selama request.
        $this->storeContext->setUser($user);
        $request->attributes->set('active_store_id', $user->store_id);

        return $next($request);
    }
}

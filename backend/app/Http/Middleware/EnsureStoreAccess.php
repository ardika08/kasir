<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class EnsureStoreAccess
{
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

        if (is_string($requested) && Str::isUuid($requested) && $requested !== $user->store_id) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses ke toko ini.',
            ], 403);
        }

        return $next($request);
    }
}

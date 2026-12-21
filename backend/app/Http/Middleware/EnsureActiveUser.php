<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user === null) {
            return response()->json(['message' => 'Sesi berakhir. Silakan masuk lagi.'], 401);
        }

        if (! in_array($user->status, [\App\Models\User::STATUS_ACTIVE, \App\Models\User::STATUS_INVITED], true)) {
            return response()->json([
                'message' => 'Akun Anda nonaktif. Hubungi pemilik toko.',
            ], 403);
        }

        return $next($request);
    }
}

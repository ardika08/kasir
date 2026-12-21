<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if ($user === null) {
            return response()->json(['message' => 'Sesi berakhir. Silakan masuk lagi.'], 401);
        }

        if (! in_array($user->role, $roles, true)) {
            return response()->json([
                'message' => $this->messageFor($user),
            ], 403);
        }

        return $next($request);
    }

    private function messageFor(User $user): string
    {
        return match ($user->role) {
            User::ROLE_CASHIER => 'Peran Kasir tidak memiliki izin untuk fitur ini.',
            User::ROLE_WAREHOUSE => 'Peran Gudang tidak memiliki izin untuk fitur ini.',
            User::ROLE_ADMIN => 'Peran Admin tidak memiliki izin untuk fitur ini.',
            default => 'Anda tidak memiliki izin untuk mengakses fitur ini.',
        };
    }
}

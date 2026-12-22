<?php

namespace App\Http\Middleware;

use App\Support\TokenLifetime;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class RenewTokenExpiry
{
    public function __construct(private readonly TokenLifetime $lifetime)
    {
    }

    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->user()?->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $this->lifetime->renewIfNeeded($token);
        }

        return $next($request);
    }
}

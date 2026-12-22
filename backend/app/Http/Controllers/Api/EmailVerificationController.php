<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class EmailVerificationController extends Controller
{
    public const STATUS_VERIFIED = 'berhasil';

    public const STATUS_ALREADY = 'sudah';

    public const STATUS_INVALID = 'gagal';

    /**
     * Tautan dari email (signed + kedaluwarsa). Dibuka langsung di browser:
     * tandai terverifikasi lalu redirect ke FRONTEND_URL/verifikasi-email?status=...
     * Klien yang meminta JSON tetap mendapat respons JSON.
     */
    public function verify(Request $request, string $id, string $hash): JsonResponse|RedirectResponse
    {
        $user = null;
        $status = self::STATUS_INVALID;

        if ($request->hasValidRelativeSignature()) {
            $user = ctype_digit($id) ? User::query()->find((int) $id) : null;

            if ($user !== null && hash_equals(sha1((string) $user->email), $hash)) {
                $status = $user->hasVerifiedEmail() ? self::STATUS_ALREADY : self::STATUS_VERIFIED;

                if ($status === self::STATUS_VERIFIED) {
                    $user->markEmailAsVerified();
                }
            }
        }

        if (! $request->expectsJson()) {
            $frontend = rtrim((string) config('kasirpro.frontend_url'), '/');

            return redirect()->away("{$frontend}/verifikasi-email?status={$status}");
        }

        if ($status === self::STATUS_INVALID) {
            return response()->json([
                'message' => 'Tautan verifikasi tidak valid atau sudah kedaluwarsa.',
            ], 403);
        }

        return response()->json([
            'message' => $status === self::STATUS_ALREADY
                ? 'Email Anda sudah terverifikasi.'
                : 'Email berhasil diverifikasi.',
            'data' => [
                'user' => new UserResource($user),
            ],
        ]);
    }

    public function resend(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Email Anda sudah terverifikasi.',
            ]);
        }

        try {
            $user->notify(new VerifyEmailNotification);
        } catch (\Throwable $exception) {
            report($exception);
        }

        return response()->json([
            'message' => 'Email verifikasi telah dikirim ulang. Periksa kotak masuk atau folder spam.',
        ]);
    }
}

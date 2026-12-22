<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ForgotPasswordRequest;
use App\Http\Requests\Api\ResetPasswordRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PasswordResetController extends Controller
{
    public function forgot(ForgotPasswordRequest $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->validated()['email']));

        // Respons selalu sama agar keberadaan email tidak bocor.
        try {
            Password::sendResetLink(['email' => $email]);
        } catch (\Throwable $exception) {
            report($exception);
        }

        return response()->json([
            'message' => 'Jika email terdaftar, kami sudah mengirim tautan atur ulang kata sandi. Periksa kotak masuk atau folder spam.',
        ]);
    }

    public function reset(ResetPasswordRequest $request): JsonResponse
    {
        $data = $request->validated();

        $status = Password::broker()->reset(
            [
                'email' => strtolower(trim((string) $data['email'])),
                'token' => (string) $data['token'],
                'password' => (string) $data['password'],
                'password_confirmation' => (string) $data['password_confirmation'],
            ],
            function (User $user, string $password) {
                DB::transaction(function () use ($user, $password) {
                    $user->forceFill([
                        'password' => $password,
                        'remember_token' => Str::random(60),
                    ])->save();

                    // Cabut semua sesi/token; baris perangkat tetap tersimpan.
                    $user->tokens()->delete();
                });
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'token' => 'Tautan atur ulang kata sandi tidak valid atau sudah kedaluwarsa.',
            ]);
        }

        return response()->json([
            'message' => 'Kata sandi berhasil diatur ulang. Silakan masuk dengan kata sandi baru.',
        ]);
    }
}

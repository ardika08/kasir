<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ResetPasswordNotification extends Notification
{
    use Queueable;

    public function __construct(public readonly string $token)
    {
        // Teks bawaan template email Laravel (subcopy, salam) memakai lang/id.json.
        $this->locale = 'id';
    }

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(User $notifiable): MailMessage
    {
        $frontend = rtrim((string) config('kasirpro.frontend_url'), '/');
        $query = http_build_query(
            ['token' => $this->token, 'email' => $notifiable->email],
            '',
            '&',
            PHP_QUERY_RFC3986,
        );
        $url = "{$frontend}/reset-sandi?{$query}";
        $expireMinutes = max(1, (int) config('auth.passwords.users.expire', 60));

        return (new MailMessage)
            ->subject('Atur ulang kata sandi KasirFlow')
            ->greeting('Halo, '.$notifiable->name)
            ->line('Kami menerima permintaan untuk mengatur ulang kata sandi akun KasirFlow Anda.')
            ->action('Atur Ulang Kata Sandi', $url)
            ->line("Tautan ini berlaku selama {$expireMinutes} menit. Jika Anda tidak meminta ini, abaikan email ini; kata sandi Anda tetap aman.")
            ->salutation('Salam, Tim KasirFlow');
    }
}

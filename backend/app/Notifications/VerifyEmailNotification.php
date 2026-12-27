<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

class VerifyEmailNotification extends Notification
{
    use Queueable;

    public function __construct()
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
        $expireHours = max(1, (int) config('kasirpro.email_verification.expire_hours', 24));
        $relative = URL::temporarySignedRoute(
            'api.auth.verify',
            now()->addHours($expireHours),
            [
                'id' => $notifiable->getKey(),
                'hash' => sha1((string) $notifiable->email),
            ],
            absolute: false,
        );

        // Signature dihitung dari path + query saja, jadi origin bisa diatur bebas:
        // tautan membuka API langsung, API menandai terverifikasi lalu redirect ke frontend.
        $origin = rtrim((string) config('kasirpro.api_public_url'), '/');
        $url = $origin.$relative;

        return (new MailMessage)
            ->subject('Verifikasi email KasirFlow')
            ->greeting('Halo, '.$notifiable->name)
            ->line('Terima kasih sudah mendaftar di KasirFlow. Konfirmasi alamat email Anda dengan menekan tombol di bawah ini.')
            ->action('Verifikasi Email', $url)
            ->line("Tautan ini berlaku selama {$expireHours} jam. Jika Anda tidak merasa mendaftar, abaikan email ini.")
            ->salutation('Salam, Tim KasirFlow');
    }
}

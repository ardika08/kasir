<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EmailVerificationTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        config([
            'kasirpro.frontend_url' => 'http://localhost:5173',
            'kasirpro.api_public_url' => 'http://localhost:5173',
        ]);
    }

    private function makeUser(array $overrides = []): User
    {
        return User::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Andi',
            'email' => 'pemilik@example.com',
            'email_verified_at' => null,
            'role' => User::ROLE_OWNER,
            'status' => User::STATUS_ACTIVE,
            ...$overrides,
        ]);
    }

    /**
     * Kirim notifikasi lalu ambil URL tombol di email-nya.
     */
    private function verificationUrl(User $user): string
    {
        Notification::fake();
        $user->notify(new VerifyEmailNotification);

        $url = null;
        Notification::assertSentTo($user, VerifyEmailNotification::class, function (VerifyEmailNotification $notification) use ($user, &$url) {
            $url = $notification->toMail($user)->actionUrl;

            return true;
        });

        return (string) $url;
    }

    /**
     * Path + query dari URL absolut, untuk dipanggil di aplikasi uji.
     */
    private function pathAndQuery(string $url): string
    {
        $parts = parse_url($url);

        return (string) $parts['path'].(isset($parts['query']) ? '?'.$parts['query'] : '');
    }

    public function test_email_link_opens_api_marks_verified_and_redirects_to_frontend(): void
    {
        $user = $this->makeUser();
        $url = $this->verificationUrl($user);

        $this->assertStringStartsWith(
            'http://localhost:5173/api/auth/email/verify/'.$user->id.'/'.sha1($user->email).'?expires=',
            $url,
        );
        $this->assertStringContainsString('signature=', $url);

        $this->get($this->pathAndQuery($url))
            ->assertRedirect('http://localhost:5173/verifikasi-email?status=berhasil');
        $this->assertNotNull($user->fresh()->email_verified_at);

        // Dibuka lagi: tetap sukses, tanda "sudah", tanggal verifikasi tidak berubah.
        $verifiedAt = $user->fresh()->email_verified_at;
        Carbon::setTestNow(now()->addMinutes(5));
        $this->get($this->pathAndQuery($url))
            ->assertRedirect('http://localhost:5173/verifikasi-email?status=sudah');
        Carbon::setTestNow();
        $this->assertEquals($verifiedAt, $user->fresh()->email_verified_at);
    }

    public function test_email_link_uses_api_public_url_when_api_lives_on_another_origin(): void
    {
        config(['kasirpro.api_public_url' => 'https://api.tokoku.test']);
        $user = $this->makeUser();

        $url = $this->verificationUrl($user);

        $this->assertStringStartsWith('https://api.tokoku.test/api/auth/email/verify/'.$user->id.'/', $url);
        // Signature hanya mencakup path + query, jadi tetap valid di origin mana pun.
        $this->get($this->pathAndQuery($url))
            ->assertRedirect('http://localhost:5173/verifikasi-email?status=berhasil');
    }

    public function test_verification_link_returns_json_when_requested_and_is_idempotent(): void
    {
        $user = $this->makeUser();
        $path = $this->pathAndQuery($this->verificationUrl($user));

        $this->getJson($path)
            ->assertOk()
            ->assertJsonPath('message', 'Email berhasil diverifikasi.')
            ->assertJsonPath('data.user.email_verified', true);

        $this->assertNotNull($user->fresh()->email_verified_at);

        $this->getJson($path)
            ->assertOk()
            ->assertJsonPath('message', 'Email Anda sudah terverifikasi.');
    }

    public function test_verification_rejects_invalid_hash_bad_signature_and_expired_link(): void
    {
        config(['kasirpro.email_verification.expire_hours' => 24]);
        $user = $this->makeUser();
        $url = $this->verificationUrl($user);

        $parts = parse_url($url);
        $segments = explode('/', trim((string) $parts['path'], '/'));
        $hash = (string) array_pop($segments);
        $id = (string) array_pop($segments);
        $query = (string) ($parts['query'] ?? '');
        $failed = 'http://localhost:5173/verifikasi-email?status=gagal';

        // Signature ikut path, jadi hash/id yang diubah ditolak.
        $this->getJson("/api/auth/email/verify/{$id}/".str_repeat('0', 40)."?{$query}")
            ->assertForbidden()
            ->assertJsonPath('message', 'Tautan verifikasi tidak valid atau sudah kedaluwarsa.');
        $this->get("/api/auth/email/verify/{$id}/".str_repeat('0', 40)."?{$query}")
            ->assertRedirect($failed);

        $this->getJson("/api/auth/email/verify/{$id}/{$hash}?expires=9999999999&signature=salah")
            ->assertForbidden()
            ->assertJsonPath('message', 'Tautan verifikasi tidak valid atau sudah kedaluwarsa.');
        $this->get("/api/auth/email/verify/{$id}/{$hash}?expires=9999999999&signature=salah")
            ->assertRedirect($failed);

        $this->getJson("/api/auth/email/verify/999999/{$hash}?{$query}")
            ->assertForbidden();

        // Tanpa signature sama sekali.
        $this->get("/api/auth/email/verify/{$id}/{$hash}")->assertRedirect($failed);

        Carbon::setTestNow(now()->addHours(25));
        $this->getJson("/api/auth/email/verify/{$id}/{$hash}?{$query}")
            ->assertForbidden()
            ->assertJsonPath('message', 'Tautan verifikasi tidak valid atau sudah kedaluwarsa.');
        $this->get("/api/auth/email/verify/{$id}/{$hash}?{$query}")
            ->assertRedirect($failed);
        Carbon::setTestNow();

        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_link_for_an_old_email_address_is_rejected_after_email_changes(): void
    {
        $user = $this->makeUser();
        $url = $this->verificationUrl($user);

        $user->forceFill(['email' => 'baru@example.com'])->save();

        $this->get($this->pathAndQuery($url))
            ->assertRedirect('http://localhost:5173/verifikasi-email?status=gagal');
        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_resend_requires_login_sends_only_when_unverified_and_is_rate_limited(): void
    {
        Notification::fake();
        config(['kasirpro.rate_limits.email_verify_resend_per_hour' => 2]);
        $user = $this->makeUser();

        $this->postJson('/api/auth/email/resend')->assertUnauthorized();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/auth/email/resend')
            ->assertOk()
            ->assertJsonPath('message', 'Email verifikasi telah dikirim ulang. Periksa kotak masuk atau folder spam.');

        Notification::assertSentToTimes($user, VerifyEmailNotification::class, 1);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/auth/email/resend')
            ->assertOk();
        Notification::assertSentToTimes($user, VerifyEmailNotification::class, 2);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/auth/email/resend')
            ->assertTooManyRequests()
            ->assertJsonPath('message', 'Terlalu banyak permintaan kirim ulang email verifikasi. Coba lagi beberapa saat lagi.');
        Notification::assertSentToTimes($user, VerifyEmailNotification::class, 2);

        $verified = $this->makeUser(['email' => 'verified@example.com', 'email_verified_at' => now()]);
        $this->actingAs($verified, 'sanctum')
            ->postJson('/api/auth/email/resend')
            ->assertOk()
            ->assertJsonPath('message', 'Email Anda sudah terverifikasi.');
        Notification::assertNotSentTo($verified, VerifyEmailNotification::class);
    }

    public function test_login_and_me_report_verification_status(): void
    {
        $user = $this->makeUser(['password' => 'rahasia123']);

        $login = $this->postJson('/api/auth/login', [
            'email' => 'pemilik@example.com',
            'password' => 'rahasia123',
        ])->assertOk()
            ->assertJsonPath('data.user.email_verified', false)
            ->assertJsonPath('data.user.email_verified_at', null);

        $user->markEmailAsVerified();

        $this->withToken($login->json('data.token'))
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email_verified', true);
    }
}

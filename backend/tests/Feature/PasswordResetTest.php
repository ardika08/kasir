<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Store;
use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
    }

    private function makeUser(array $overrides = []): User
    {
        return User::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Andi',
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
            'role' => User::ROLE_CASHIER,
            'status' => User::STATUS_ACTIVE,
            ...$overrides,
        ]);
    }

    private function latestResetToken(User $user): string
    {
        $notification = Notification::sent($user, ResetPasswordNotification::class)->last();

        $this->assertNotNull($notification, 'Notifikasi reset kata sandi tidak terkirim.');

        return $notification->token;
    }

    public function test_forgot_password_response_is_identical_for_known_and_unknown_email(): void
    {
        Notification::fake();
        $user = $this->makeUser();

        $known = $this->postJson('/api/auth/forgot-password', ['email' => ' KASIR@Example.com ']);
        $unknown = $this->postJson('/api/auth/forgot-password', ['email' => 'tidakada@example.com']);

        $known->assertOk();
        $unknown->assertOk();
        $this->assertSame($known->json(), $unknown->json());
        $this->assertSame(
            'Jika email terdaftar, kami sudah mengirim tautan atur ulang kata sandi. Periksa kotak masuk atau folder spam.',
            $known->json('message'),
        );

        Notification::assertSentTo($user, ResetPasswordNotification::class, function (ResetPasswordNotification $notification) use ($user) {
            $mail = $notification->toMail($user);

            return str_contains($mail->actionUrl, 'http://localhost:5173/reset-sandi?token=')
                && str_contains($mail->actionUrl, 'email=kasir%40example.com');
        });
        Notification::assertSentTimes(ResetPasswordNotification::class, 1);
    }

    public function test_forgot_password_validates_email_and_rate_limits_per_ip(): void
    {
        Notification::fake();
        config(['kasirpro.rate_limits.forgot_password_per_hour' => 3]);

        $this->postJson('/api/auth/forgot-password', [])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Email wajib diisi.');

        $this->postJson('/api/auth/forgot-password', ['email' => 'salah'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Format email tidak valid.');

        $this->postJson('/api/auth/forgot-password', ['email' => 'satu@example.com'])->assertOk();

        $this->postJson('/api/auth/forgot-password', ['email' => 'dua@example.com'])
            ->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', 'Terlalu banyak permintaan atur ulang kata sandi. Coba lagi beberapa saat lagi.');
    }

    public function test_forgot_password_is_rate_limited_per_email_across_ips_without_leaking_existence(): void
    {
        Notification::fake();
        config([
            'kasirpro.rate_limits.forgot_password_per_hour' => 100,
            'kasirpro.rate_limits.forgot_password_per_email_per_hour' => 2,
        ]);
        $this->makeUser();

        foreach (['kasir@example.com', 'tidakada@example.com'] as $email) {
            foreach (['10.0.0.1', '10.0.0.2'] as $ip) {
                $this->withServerVariables(['REMOTE_ADDR' => $ip])
                    ->postJson('/api/auth/forgot-password', ['email' => $email])
                    ->assertOk();
            }

            // Percobaan ketiga untuk email yang sama dari IP lain tetap ditolak,
            // dengan respons yang sama untuk email terdaftar maupun tidak.
            $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.3'])
                ->postJson('/api/auth/forgot-password', ['email' => strtoupper($email)])
                ->assertTooManyRequests()
                ->assertJsonPath('message', 'Terlalu banyak permintaan atur ulang kata sandi. Coba lagi beberapa saat lagi.');
        }

        // Email lain dari IP yang sama tidak ikut terblokir.
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.3'])
            ->postJson('/api/auth/forgot-password', ['email' => 'lain@example.com'])
            ->assertOk();
    }

    public function test_reset_password_changes_password_revokes_all_tokens_keeps_devices_and_is_single_use(): void
    {
        Notification::fake();
        $user = $this->makeUser();
        $device = Device::query()->create([
            'store_id' => $this->store->id,
            'client_id' => 'client-a',
            'name' => 'Komputer Kasir',
            'type' => Device::TYPE_DESKTOP,
            'status' => Device::STATUS_ACTIVE,
            'user_id' => $user->id,
        ]);
        $first = $user->createToken('HP');
        $second = $user->createToken('Laptop');
        $second->accessToken->forceFill(['device_id' => $device->id])->save();

        $this->postJson('/api/auth/forgot-password', ['email' => $user->email])->assertOk();
        $token = $this->latestResetToken($user);
        $this->assertNotEmpty($token);

        $this->postJson('/api/auth/reset-password', [
            'email' => ' KASIR@example.com ',
            'token' => $token,
            'password' => 'sandiBaru123',
            'password_confirmation' => 'sandiBaru123',
        ])
            ->assertOk()
            ->assertJsonPath('message', 'Kata sandi berhasil diatur ulang. Silakan masuk dengan kata sandi baru.');

        $this->assertTrue(Hash::check('sandiBaru123', $user->fresh()->password));
        $this->assertSame(0, $user->tokens()->count());
        $this->assertDatabaseHas('devices', ['id' => $device->id]);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);

        $this->app['auth']->forgetGuards();
        $this->withToken($first->plainTextToken)->getJson('/api/auth/me')->assertUnauthorized();

        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'rahasia123'])
            ->assertUnauthorized();
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'sandiBaru123'])
            ->assertOk();

        // Token reset sekali pakai.
        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'sandiLain123',
            'password_confirmation' => 'sandiLain123',
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.token.0', 'Tautan atur ulang kata sandi tidak valid atau sudah kedaluwarsa.');
    }

    public function test_reset_rejects_wrong_expired_token_and_invalid_password(): void
    {
        Notification::fake();
        config(['kasirpro.rate_limits.reset_password_per_hour' => 50]);
        $user = $this->makeUser(['email' => 'owner@example.com']);

        $this->postJson('/api/auth/forgot-password', ['email' => $user->email])->assertOk();
        $token = $this->latestResetToken($user);

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => 'token-salah',
            'password' => 'sandiBaru123',
            'password_confirmation' => 'sandiBaru123',
        ])->assertUnprocessable()
            ->assertJsonPath('errors.token.0', 'Tautan atur ulang kata sandi tidak valid atau sudah kedaluwarsa.');

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'pendek',
            'password_confirmation' => 'beda12345',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->assertTrue(Hash::check('rahasia123', $user->fresh()->password));

        Carbon::setTestNow(now()->addMinutes(61));
        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'sandiBaru123',
            'password_confirmation' => 'sandiBaru123',
        ])->assertUnprocessable()
            ->assertJsonPath('errors.token.0', 'Tautan atur ulang kata sandi tidak valid atau sudah kedaluwarsa.');
        Carbon::setTestNow();

        $this->assertTrue(Hash::check('rahasia123', $user->fresh()->password));
    }

    public function test_reset_password_is_rate_limited_and_employee_email_is_verified_on_creation(): void
    {
        Notification::fake();
        config(['kasirpro.rate_limits.reset_password_per_hour' => 1]);

        $this->postJson('/api/auth/reset-password', [
            'email' => 'a@example.com',
            'token' => 'salah',
            'password' => 'sandiBaru123',
            'password_confirmation' => 'sandiBaru123',
        ])->assertUnprocessable();

        $this->postJson('/api/auth/reset-password', [
            'email' => 'b@example.com',
            'token' => 'salah',
            'password' => 'sandiBaru123',
            'password_confirmation' => 'sandiBaru123',
        ])->assertTooManyRequests()
            ->assertJsonPath('message', 'Terlalu banyak percobaan atur ulang kata sandi. Coba lagi beberapa saat lagi.');

        $owner = $this->makeUser(['email' => 'pemilik@example.com', 'role' => User::ROLE_OWNER]);
        $created = $this->actingAs($owner, 'sanctum')->postJson('/api/users', [
            'name' => 'Karyawan Baru',
            'email' => 'karyawan@example.com',
            'role' => 'cashier',
            'password' => 'sandiAwal123',
        ])->assertCreated();

        $this->assertTrue($created->json('data.email_verified'));
        $this->assertNotNull(User::query()->where('email', 'karyawan@example.com')->firstOrFail()->email_verified_at);
    }
}

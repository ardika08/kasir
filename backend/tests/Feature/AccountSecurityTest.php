<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AccountSecurityTest extends TestCase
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
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
            'role' => User::ROLE_CASHIER,
            'status' => User::STATUS_ACTIVE,
            ...$overrides,
        ]);
    }

    public function test_changing_password_keeps_current_token_and_revokes_other_tokens(): void
    {
        $user = $this->makeUser();
        $current = $user->createToken('HP Kasir');
        $other = $user->createToken('Laptop Kasir');

        $this->app['auth']->forgetGuards();
        $this->withToken($current->plainTextToken)
            ->postJson('/api/auth/password', [
                'current_password' => 'rahasia123',
                'password' => 'sandiBaru123',
                'password_confirmation' => 'sandiBaru123',
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Kata sandi berhasil diperbarui. Sesi di perangkat lain telah dikeluarkan.');

        $this->assertTrue(Hash::check('sandiBaru123', $user->fresh()->password));

        // Hanya token aktif yang tersisa.
        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $current->accessToken->id]);

        // Sesi lain langsung tercabut.
        $this->app['auth']->forgetGuards();
        $this->withToken($other->plainTextToken)->getJson('/api/auth/me')->assertUnauthorized();

        // Sesi aktif tetap bisa dipakai.
        $this->app['auth']->forgetGuards();
        $this->withToken($current->plainTextToken)->getJson('/api/auth/me')->assertOk();

        // Login dengan sandi baru berhasil, sandi lama ditolak.
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
        ])->assertUnauthorized();

        $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'sandiBaru123',
        ])->assertOk();
    }

    public function test_every_role_can_change_own_password(): void
    {
        config(['kasirpro.rate_limits.password_change_per_minute' => 50]);

        foreach (User::ROLES as $role) {
            $user = $this->makeUser([
                'email' => $role.'@example.com',
                'password' => 'rahasia123',
                'role' => $role,
            ]);

            $this->actingAs($user, 'sanctum')
                ->postJson('/api/auth/password', [
                    'current_password' => 'rahasia123',
                    'password' => 'sandiBaru123',
                    'password_confirmation' => 'sandiBaru123',
                ])
                ->assertOk();

            $this->assertTrue(Hash::check('sandiBaru123', $user->fresh()->password));
            $this->app['auth']->forgetGuards();
        }
    }

    public function test_password_change_validates_current_new_and_confirmation(): void
    {
        config(['kasirpro.rate_limits.password_change_per_minute' => 50]);

        $user = $this->makeUser();
        $this->actingAs($user, 'sanctum');

        $this->postJson('/api/auth/password', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password', 'password', 'password_confirmation']);

        $this->postJson('/api/auth/password', [
            'current_password' => 'salah123',
            'password' => 'sandiBaru123',
            'password_confirmation' => 'sandiBaru123',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password'])
            ->assertJsonPath('errors.current_password.0', 'Kata sandi saat ini salah.');

        $this->postJson('/api/auth/password', [
            'current_password' => 'rahasia123',
            'password' => 'pendek',
            'password_confirmation' => 'pendek',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->postJson('/api/auth/password', [
            'current_password' => 'rahasia123',
            'password' => 'sandiBaru123',
            'password_confirmation' => 'beda12345',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->postJson('/api/auth/password', [
            'current_password' => 'rahasia123',
            'password' => 'rahasia123',
            'password_confirmation' => 'rahasia123',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password'])
            ->assertJsonPath('errors.password.0', 'Kata sandi baru tidak boleh sama dengan kata sandi saat ini.');

        $this->assertTrue(Hash::check('rahasia123', $user->fresh()->password));
    }

    public function test_password_change_is_rate_limited_with_retry_after(): void
    {
        config(['kasirpro.rate_limits.password_change_per_minute' => 2]);

        $user = $this->makeUser();
        $this->actingAs($user, 'sanctum');

        for ($i = 0; $i < 2; $i++) {
            $this->postJson('/api/auth/password', [
                'current_password' => 'salah123',
                'password' => 'sandiBaru123',
                'password_confirmation' => 'sandiBaru123',
            ])->assertUnprocessable();
        }

        $response = $this->postJson('/api/auth/password', [
            'current_password' => 'rahasia123',
            'password' => 'sandiBaru123',
            'password_confirmation' => 'sandiBaru123',
        ]);

        $response->assertTooManyRequests()
            ->assertJsonPath('message', 'Terlalu banyak percobaan ganti kata sandi. Coba lagi beberapa saat lagi.');

        $this->assertNotEmpty($response->headers->get('Retry-After'));
        $this->assertGreaterThan(0, (int) $response->headers->get('Retry-After'));
    }
}

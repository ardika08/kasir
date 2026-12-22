<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create(['name' => 'Warung Sinar Jaya']);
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

    public function test_login_returns_token_and_user_profile_and_me_works(): void
    {
        $user = $this->makeUser();

        $login = $this->postJson('/api/auth/login', [
            'email' => 'KASIR@example.com',
            'password' => 'rahasia123',
            'device_name' => 'Kasir Depan',
        ]);

        $login->assertOk()
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.user.id', $user->id)
            ->assertJsonPath('data.user.role', 'cashier')
            ->assertJsonPath('data.user.store_id', $this->store->id)
            ->assertJsonPath('data.store.id', $this->store->id);

        $token = $login->json('data.token');
        $this->assertNotEmpty($token);
        $this->assertNotNull($user->fresh()->last_active_at);

        $this->withToken($token)->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email', 'kasir@example.com')
            ->assertJsonPath('data.store.name', 'Warung Sinar Jaya');

        $this->assertDatabaseHas('personal_access_tokens', [
            'tokenable_id' => $user->id,
            'name' => 'Kasir Depan',
        ]);
    }

    public function test_wrong_password_and_unknown_email_return_same_error(): void
    {
        $this->makeUser();

        $wrongPassword = $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'salah-sekali',
        ]);

        $unknownEmail = $this->postJson('/api/auth/login', [
            'email' => 'tidakada@example.com',
            'password' => 'rahasia123',
        ]);

        $wrongPassword->assertStatus(401);
        $unknownEmail->assertStatus(401);
        $this->assertSame(
            $wrongPassword->json('message'),
            $unknownEmail->json('message'),
        );
        $this->assertSame('Email atau kata sandi salah.', $wrongPassword->json('message'));
    }

    public function test_inactive_user_cannot_login(): void
    {
        $this->makeUser(['status' => User::STATUS_INACTIVE]);

        $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
        ])->assertForbidden()
            ->assertJsonPath('message', 'Akun Anda nonaktif. Hubungi pemilik toko.');

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_login_is_rate_limited_after_five_attempts(): void
    {
        $this->makeUser();

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', [
                'email' => 'kasir@example.com',
                'password' => 'salah-sekali',
            ])->assertStatus(401);
        }

        $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
        ])->assertStatus(429)
            ->assertJsonPath('message', 'Terlalu banyak percobaan masuk. Coba lagi beberapa saat lagi.');
    }

    public function test_login_validates_required_fields(): void
    {
        $this->postJson('/api/auth/login', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_logout_only_revokes_current_token(): void
    {
        $user = $this->makeUser();

        $first = $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
            'device_name' => 'HP',
        ])->json('data.token');

        $second = $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
            'device_name' => 'Laptop',
        ])->json('data.token');

        $this->withToken($first)->postJson('/api/auth/logout')
            ->assertOk()
            ->assertJsonPath('message', 'Berhasil keluar.');

        $this->assertDatabaseCount('personal_access_tokens', 1);

        $this->app['auth']->forgetGuards();
        $this->withToken($first)->getJson('/api/auth/me')->assertUnauthorized();

        $this->app['auth']->forgetGuards();
        $this->withToken($second)->getJson('/api/auth/me')->assertOk();
    }

    public function test_protected_endpoints_require_token_while_public_catalog_stays_open(): void
    {
        $this->store->forceFill([
            'catalog_slug' => 'warung-sinar-jaya',
            'catalog_active' => true,
        ])->save();

        $this->getJson('/api/products?store_id='.$this->store->id)->assertUnauthorized();
        $this->postJson('/api/transactions', [])->assertUnauthorized();
        $this->getJson('/api/users')->assertUnauthorized();
        $this->postJson('/api/sync/push', [])->assertUnauthorized();
        $this->patchJson('/api/catalog/settings', [])->assertUnauthorized();

        $this->getJson('/api/catalog/warung-sinar-jaya')->assertOk();
    }

    public function test_invited_user_becomes_active_after_first_login(): void
    {
        $user = $this->makeUser(['status' => User::STATUS_INVITED]);

        $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
        ])->assertOk();

        $this->assertSame(User::STATUS_ACTIVE, $user->fresh()->status);
    }

    public function test_token_of_deactivated_user_is_rejected_and_revoked(): void
    {
        $user = $this->makeUser();
        $token = $user->createToken('HP')->plainTextToken;

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertOk();

        $user->forceFill(['status' => User::STATUS_INACTIVE])->save();
        $user->tokens()->delete();

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertUnauthorized();

        $this->assertTrue(Hash::check('rahasia123', $user->fresh()->password));
    }

    public function test_login_is_rate_limited_per_ip_across_many_emails(): void
    {
        for ($i = 0; $i < 30; $i++) {
            $this->postJson('/api/auth/login', ['email' => "coba{$i}@example.com", 'password' => 'salah123'])
                ->assertUnauthorized();
        }

        $this->postJson('/api/auth/login', ['email' => 'lain@example.com', 'password' => 'salah123'])
            ->assertTooManyRequests();
    }

    /**
     * Menelusuri semua route agar endpoint baru tanpa login langsung ketahuan.
     */
    public function test_every_api_route_requires_login_except_the_public_ones(): void
    {
        $public = [
            'api.catalog.show',
            'api.catalog.orders.store',
            'api.auth.login',
            'api.auth.register',
            'api.auth.verify',
            'api.auth.forgot-password',
            'api.auth.reset-password',
        ];
        $checked = 0;

        foreach (\Illuminate\Support\Facades\Route::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/') || in_array($route->getName(), $public, true)) {
                continue;
            }

            $uri = preg_replace('/\{[^}]+\}/', (string) \Illuminate\Support\Str::uuid(), $route->uri());

            foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                $this->assertSame(401, $this->json($method, "/{$uri}")->status(), "{$method} {$uri} terbuka tanpa login.");
                $checked++;
            }

            $checkedNames[] = $route->getName();
        }

        $this->assertGreaterThan(40, $checked);

        // Route kategori ikut ditelusuri (bukan publik).
        foreach ([
            'api.categories.index',
            'api.categories.show',
            'api.categories.store',
            'api.categories.update',
            'api.categories.move',
            'api.categories.destroy',
        ] as $name) {
            $this->assertContains($name, $checkedNames ?? [], "Route {$name} tidak ditelusuri.");
        }
    }
}

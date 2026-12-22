<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Store;
use App\Models\Unit;
use App\Models\User;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $overrides = []): array
    {
        return [
            'name' => 'Budi Santoso',
            'store_name' => 'Toko Budi Makmur',
            'email' => 'BUDI@Example.com ',
            'password' => 'rahasia123',
            'password_confirmation' => 'rahasia123',
            'website' => '',
            'device_name' => 'Chrome di Windows',
            'device_id' => 'client-register-1',
            'device_type' => 'desktop',
            'device_os' => 'Windows',
            'device_browser' => 'Chrome',
            ...$overrides,
        ];
    }

    public function test_register_creates_store_owner_units_device_and_token_with_login_shape(): void
    {
        Notification::fake();

        $response = $this->postJson('/api/auth/register', $this->payload());

        $response->assertCreated()
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.user.name', 'Budi Santoso')
            ->assertJsonPath('data.user.email', 'budi@example.com')
            ->assertJsonPath('data.user.role', 'owner')
            ->assertJsonPath('data.user.status', 'active')
            ->assertJsonPath('data.user.email_verified', false)
            ->assertJsonPath('data.store.name', 'Toko Budi Makmur')
            ->assertJsonStructure([
                'data' => [
                    'token',
                    'token_type',
                    'token_expires_at',
                    'user' => ['id', 'store_id', 'name', 'email', 'role', 'status', 'email_verified'],
                    'store' => ['id', 'name', 'catalog_slug', 'plan', 'receipt_width', 'timezone'],
                ],
            ]);

        $storeId = $response->json('data.store.id');
        $this->assertNotEmpty($response->json('data.token'));
        $this->assertSame('toko-budi-makmur', $response->json('data.store.catalog_slug'));

        $store = Store::query()->findOrFail($storeId);
        $this->assertSame('Toko Budi Makmur', $store->name);
        $this->assertSame('Asia/Jakarta', $store->timezone);

        $user = User::query()->where('email', 'budi@example.com')->firstOrFail();
        $this->assertSame($storeId, $user->store_id);
        $this->assertSame(User::ROLE_OWNER, $user->role);
        $this->assertSame(User::STATUS_ACTIVE, $user->status);
        $this->assertNull($user->email_verified_at);
        $this->assertNotNull($user->last_active_at);

        $this->assertSame(8, Unit::query()->where('store_id', $storeId)->count());
        $this->assertSame(0, $store->products()->count());
        $this->assertSame(0, $store->suppliers()->count());

        $device = Device::query()->where('store_id', $storeId)->sole();
        $this->assertSame('client-register-1', $device->client_id);
        $this->assertSame($user->id, $device->user_id);
        $this->assertSame(Device::STATUS_ACTIVE, $device->status);

        $tokenId = $user->tokens()->sole()->id;
        $this->assertDatabaseHas('personal_access_tokens', [
            'id' => $tokenId,
            'device_id' => $device->id,
            'name' => 'Chrome di Windows',
        ]);

        Notification::assertSentTo($user, VerifyEmailNotification::class);

        // Email belum terverifikasi tidak memblokir pemakaian API.
        $this->withToken($response->json('data.token'))
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email_verified', false)
            ->assertJsonPath('data.store.id', $storeId);

        $this->withToken($response->json('data.token'))
            ->getJson('/api/products')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->withToken($response->json('data.token'))
            ->getJson('/api/units')
            ->assertOk()
            ->assertJsonCount(8, 'data');
    }

    public function test_register_validates_indonesian_errors_per_field(): void
    {
        $this->postJson('/api/auth/register', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'name',
                'store_name',
                'email',
                'password',
                'password_confirmation',
            ])
            ->assertJsonPath('errors.name.0', 'Nama pemilik wajib diisi.')
            ->assertJsonPath('errors.store_name.0', 'Nama toko wajib diisi.')
            ->assertJsonPath('errors.email.0', 'Email wajib diisi.')
            ->assertJsonPath('errors.password.0', 'Kata sandi wajib diisi.');

        $this->postJson('/api/auth/register', $this->payload([
            'email' => 'bukan-email',
            'store_name' => str_repeat('a', 61),
            'password' => 'pendek',
            'password_confirmation' => 'beda12345',
        ]))->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Format email tidak valid.')
            ->assertJsonPath('errors.store_name.0', 'Nama toko maksimal 60 karakter.')
            ->assertJsonPath('errors.password.0', 'Kata sandi minimal 8 karakter.');

        $this->postJson('/api/auth/register', $this->payload([
            'password' => 'rahasia123',
            'password_confirmation' => 'rahasia124',
        ]))->assertUnprocessable()
            ->assertJsonPath('errors.password.0', 'Konfirmasi kata sandi tidak cocok.');
    }

    public function test_register_rejects_honeypot_and_existing_email_without_partial_data(): void
    {
        Notification::fake();
        $existing = Store::factory()->create(['name' => 'Toko Lama']);
        $user = User::factory()->create([
            'store_id' => $existing->id,
            'email' => 'kasir@example.com',
        ]);

        $this->postJson('/api/auth/register', $this->payload(['website' => 'https://spam.example']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.website.0', 'Pendaftaran tidak dapat diproses.');

        $this->postJson('/api/auth/register', $this->payload(['email' => 'KASIR@example.com']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Email sudah terdaftar. Gunakan email lain atau masuk ke akun Anda.');

        $this->assertSame(1, Store::query()->count());
        $this->assertSame(1, User::query()->count());
        $this->assertSame(0, Device::query()->count());
        $this->assertSame(0, $user->tokens()->count());
        Notification::assertNothingSent();
    }

    public function test_register_rejects_email_already_stored_with_different_case(): void
    {
        Notification::fake();
        $existing = Store::factory()->create(['name' => 'Toko Lama']);
        // Data lama bisa tersimpan tidak lowercase; SQLite membandingkan case-sensitive.
        User::factory()->create([
            'store_id' => $existing->id,
            'email' => 'Campur.Huruf@Example.com',
        ]);

        $this->postJson('/api/auth/register', $this->payload(['email' => 'campur.huruf@example.com']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Email sudah terdaftar. Gunakan email lain atau masuk ke akun Anda.');

        $this->assertSame(1, Store::query()->count());
        $this->assertSame(1, User::query()->count());
        Notification::assertNothingSent();
    }

    public function test_register_ignores_client_store_id_and_makes_unique_slugs(): void
    {
        Notification::fake();
        $existing = Store::factory()->create(['name' => 'Toko Budi Makmur']);

        $first = $this->postJson('/api/auth/register', $this->payload([
            'email' => 'satu@example.com',
            'store_id' => $existing->id,
        ]))->assertCreated();

        $this->assertNotSame($existing->id, $first->json('data.store.id'));
        $this->assertSame('toko-budi-makmur-2', $first->json('data.store.catalog_slug'));

        $second = $this->postJson('/api/auth/register', $this->payload([
            'email' => 'dua@example.com',
            'device_id' => 'client-register-2',
        ]))->assertCreated();

        $this->assertNotSame($first->json('data.store.id'), $second->json('data.store.id'));
        $this->assertSame('toko-budi-makmur-3', $second->json('data.store.catalog_slug'));
        $this->assertSame(8, Unit::query()->where('store_id', $second->json('data.store.id'))->count());
        $this->assertSame(2, Device::query()->count());
    }

    public function test_register_is_rate_limited_per_ip_from_config(): void
    {
        Notification::fake();
        config(['kasirpro.rate_limits.register_per_hour' => 1]);

        $this->postJson('/api/auth/register', $this->payload(['email' => 'satu@example.com']))
            ->assertCreated();

        $blocked = $this->postJson('/api/auth/register', $this->payload(['email' => 'dua@example.com']));

        $blocked->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', 'Terlalu banyak percobaan pendaftaran. Coba lagi beberapa saat lagi.');
        $this->assertSame(1, Store::query()->count());
    }
}

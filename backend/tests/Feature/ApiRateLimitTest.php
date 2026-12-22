<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApiRateLimitTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
    }

    public function test_general_api_limit_is_per_user_and_device_with_indonesian_429(): void
    {
        config(['kasirpro.rate_limits.api_per_minute' => 2]);

        $user = $this->authenticate($this->store->id);

        $this->withHeader('X-Device-Id', 'device-a')->getJson('/api/auth/me')->assertOk();
        $this->withHeader('X-Device-Id', 'device-a')->getJson('/api/auth/me')->assertOk();

        $blocked = $this->withHeader('X-Device-Id', 'device-a')->getJson('/api/auth/me');

        $blocked->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertHeader('X-RateLimit-Limit', '2')
            ->assertJsonPath('message', 'Terlalu banyak permintaan. Coba lagi beberapa saat lagi.');
        $this->assertGreaterThan(0, (int) $blocked->headers->get('Retry-After'));

        // Perangkat lain milik pengguna yang sama punya kuota sendiri.
        $this->withHeader('X-Device-Id', 'device-b')->getJson('/api/auth/me')->assertOk();

        // Pengguna lain di perangkat yang sama juga punya kuota sendiri.
        $other = User::factory()->create([
            'store_id' => $this->store->id,
            'role' => User::ROLE_CASHIER,
            'status' => User::STATUS_ACTIVE,
        ]);
        $this->actingAs($other, 'sanctum');

        $this->withHeader('X-Device-Id', 'device-a')->getJson('/api/auth/me')->assertOk();
        $this->withHeader('X-Device-Id', 'device-a')->getJson('/api/auth/me')->assertOk();
        $this->withHeader('X-Device-Id', 'device-a')->getJson('/api/auth/me')->assertTooManyRequests();
    }

    public function test_report_export_uses_stricter_heavy_limit(): void
    {
        config([
            'kasirpro.rate_limits.api_per_minute' => 50,
            'kasirpro.rate_limits.api_heavy_per_minute' => 1,
        ]);

        $this->authenticate($this->store->id);

        $url = '/api/reports/export?'.http_build_query([
            'from' => '2026-10-17',
            'to' => '2026-10-18',
        ]);

        $this->get($url)->assertOk();

        $blocked = $this->get($url);
        $blocked->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', 'Terlalu banyak permintaan untuk unggah foto atau ekspor laporan. Coba lagi beberapa saat lagi.');

        // Endpoint umum tetap lega karena bucket berbeda.
        $this->getJson('/api/auth/me')->assertOk();
    }

    public function test_photo_upload_uses_stricter_heavy_limit(): void
    {
        config([
            'kasirpro.rate_limits.api_per_minute' => 50,
            'kasirpro.rate_limits.api_heavy_per_minute' => 1,
        ]);

        // Endpoint unggah foto ada di grup role owner/admin/warehouse.
        $this->authenticate($this->store->id, User::ROLE_WAREHOUSE);
        $product = \App\Models\Product::factory()->create(['store_id' => $this->store->id]);

        // Request pertama lolos middleware rate limit (boleh gagal validasi 422).
        $first = $this->postJson("/api/products/{$product->id}/photo", []);
        $this->assertNotSame(429, $first->status());

        $second = $this->postJson("/api/products/{$product->id}/photo", []);
        $second->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', 'Terlalu banyak permintaan untuk unggah foto atau ekspor laporan. Coba lagi beberapa saat lagi.');
    }

    public function test_sync_has_looser_limit_and_separate_bucket(): void
    {
        config([
            'kasirpro.rate_limits.api_per_minute' => 1,
            'kasirpro.rate_limits.api_sync_per_minute' => 4,
        ]);

        $this->authenticate($this->store->id);

        for ($i = 0; $i < 4; $i++) {
            $this->getJson('/api/sync/pull')->assertOk();
        }

        $blocked = $this->getJson('/api/sync/pull');
        $blocked->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', 'Terlalu banyak permintaan sinkronisasi. Coba lagi beberapa saat lagi.');

        // Endpoint umum punya bucket sendiri.
        $this->getJson('/api/auth/me')->assertOk();
        $this->getJson('/api/auth/me')->assertTooManyRequests();
    }
}

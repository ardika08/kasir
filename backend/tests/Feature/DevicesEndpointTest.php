<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DevicesEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create(['name' => 'Toko A']);
        $this->owner = User::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Pemilik',
            'email' => 'owner@example.com',
            'password' => 'password',
            'role' => User::ROLE_OWNER,
            'status' => User::STATUS_ACTIVE,
        ]);
    }

    private function login(string $email = 'owner@example.com', array $device = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/auth/login', [
            'email' => $email,
            'password' => 'password',
            ...$device,
        ]);
    }

    public function test_login_registers_device_and_binds_token_to_device(): void
    {
        $response = $this->login(device: [
            'device_id' => 'device-owner-1',
            'device_name' => 'Komputer Toko',
            'device_type' => 'desktop',
            'device_os' => 'Windows 11',
            'device_browser' => 'Chrome',
        ]);

        $response->assertOk();

        $device = Device::query()->where('client_id', 'device-owner-1')->first();
        $this->assertNotNull($device);
        $this->assertSame($this->store->id, $device->store_id);
        $this->assertSame('Komputer Toko', $device->name);
        $this->assertSame('desktop', $device->type);
        $this->assertSame('Windows 11', $device->os);
        $this->assertSame('Chrome', $device->browser);
        $this->assertSame($this->owner->id, $device->user_id);
        $this->assertSame(Device::STATUS_ACTIVE, $device->status);
        $this->assertNotNull($device->last_active_at);

        $this->assertDatabaseHas('personal_access_tokens', [
            'tokenable_id' => $this->owner->id,
            'device_id' => $device->id,
        ]);

        // Login ulang dari perangkat yang sama memperbarui catatan yang sama.
        $this->login(device: [
            'device_id' => 'device-owner-1',
            'device_type' => 'desktop',
            'device_os' => 'Windows 11',
            'device_browser' => 'Edge',
        ])->assertOk();

        $this->assertSame(1, Device::query()->where('client_id', 'device-owner-1')->count());
        $this->assertSame('Komputer Toko', $device->fresh()->name);
        $this->assertSame('Edge', $device->fresh()->browser);
    }

    public function test_login_uses_default_device_name_and_type(): void
    {
        $this->login(device: [
            'device_id' => 'device-phone-1',
            'device_type' => 'phone',
            'device_os' => 'Android 14',
            'device_browser' => 'Chrome',
        ])->assertOk();

        $device = Device::query()->where('client_id', 'device-phone-1')->first();
        $this->assertNotNull($device);
        $this->assertSame('Chrome di Android 14', $device->name);
        $this->assertSame('phone', $device->type);
    }

    public function test_disabled_device_cannot_login_and_receives_specific_code(): void
    {
        $this->login(device: ['device_id' => 'device-kasir-1'])->assertOk();
        $device = Device::query()->where('client_id', 'device-kasir-1')->firstOrFail();
        $device->forceFill(['status' => Device::STATUS_INACTIVE])->save();

        $tokensBefore = \DB::table('personal_access_tokens')->count();

        $this->login(device: ['device_id' => 'device-kasir-1'])
            ->assertStatus(423)
            ->assertJsonPath('code', 'device_disabled')
            ->assertJsonPath('message', 'Perangkat dinonaktifkan, hubungi pemilik.');

        $this->assertSame($tokensBefore, \DB::table('personal_access_tokens')->count());
    }

    public function test_owner_can_list_update_and_unassign_devices_within_store(): void
    {
        $cashier = User::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Kasir',
            'role' => User::ROLE_CASHIER,
            'status' => User::STATUS_ACTIVE,
        ]);
        $this->login(device: [
            'device_id' => 'device-owner-1',
            'device_name' => 'Komputer Pemilik',
        ])->assertOk();
        $ownerToken = $this->login(device: [
            'device_id' => 'device-kasir-1',
            'device_name' => 'Kasir Depan',
        ])->assertOk()->json('data.token');

        $this->login('owner@example.com', ['device_id' => 'device-owner-1'])->assertOk();
        $ownerDevice = Device::query()->where('client_id', 'device-owner-1')->firstOrFail();
        $kasirDevice = Device::query()->where('client_id', 'device-kasir-1')->firstOrFail();

        // Perangkat toko lain tidak boleh terlihat.
        $otherStore = Store::factory()->create();
        $otherDevice = Device::create([
            'store_id' => $otherStore->id,
            'client_id' => 'device-lain',
            'name' => 'Toko Lain',
            'type' => 'desktop',
            'status' => Device::STATUS_ACTIVE,
        ]);

        $ownerToken = $this->login(device: ['device_id' => 'device-owner-1'])->json('data.token');

        $this->withToken($ownerToken)->getJson('/api/devices')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonFragment(['name' => 'Komputer Pemilik', 'is_current' => true])
            ->assertJsonFragment(['name' => 'Kasir Depan', 'is_current' => false])
            ->assertJsonMissing(['name' => 'Toko Lain']);

        $this->withToken($ownerToken)
            ->patchJson("/api/devices/{$kasirDevice->id}", [
                'name' => 'Kasir Depan Baru',
                'user_id' => $cashier->id,
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Kasir Depan Baru')
            ->assertJsonPath('data.user_id', $cashier->id)
            ->assertJsonPath('data.user.name', 'Kasir');

        $this->withToken($ownerToken)
            ->patchJson("/api/devices/{$kasirDevice->id}", ['user_id' => null])
            ->assertOk()
            ->assertJsonPath('data.user_id', null)
            ->assertJsonPath('data.user', null);

        $this->withToken($ownerToken)
            ->patchJson("/api/devices/{$kasirDevice->id}", ['name' => '   '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->withToken($ownerToken)
            ->patchJson("/api/devices/{$otherDevice->id}", ['name' => 'Bajak'])
            ->assertNotFound();
        $this->withToken($ownerToken)
            ->postJson("/api/devices/{$otherDevice->id}/deactivate")
            ->assertNotFound();
        $this->withToken($ownerToken)
            ->deleteJson("/api/devices/{$otherDevice->id}")
            ->assertNotFound();

        // Pengguna dari toko lain tidak bisa ditugaskan.
        $foreignUser = User::factory()->create(['store_id' => $otherStore->id]);
        $this->withToken($ownerToken)
            ->patchJson("/api/devices/{$kasirDevice->id}", ['user_id' => $foreignUser->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['user_id']);

        $this->assertSame($ownerDevice->id, Device::find($ownerDevice->id)?->id);
        $this->assertNotNull(Device::find($kasirDevice->id));
        $this->assertNotNull(Device::find($otherDevice->id));
    }

    public function test_non_owner_roles_are_forbidden_from_device_endpoints(): void
    {
        $device = Device::create([
            'store_id' => $this->store->id,
            'client_id' => 'device-x',
            'name' => 'Perangkat',
            'type' => 'desktop',
            'status' => Device::STATUS_ACTIVE,
        ]);

        foreach ([User::ROLE_ADMIN, User::ROLE_CASHIER, User::ROLE_WAREHOUSE] as $role) {
            $this->actingAs(User::factory()->create([
                'store_id' => $this->store->id,
                'role' => $role,
                'status' => User::STATUS_ACTIVE,
            ]), 'sanctum');

            $this->getJson('/api/devices')->assertForbidden();
            $this->patchJson("/api/devices/{$device->id}", ['name' => 'X'])->assertForbidden();
            $this->postJson("/api/devices/{$device->id}/deactivate")->assertForbidden();
            $this->postJson("/api/devices/{$device->id}/activate")->assertForbidden();
            $this->deleteJson("/api/devices/{$device->id}")->assertForbidden();
        }
    }

    public function test_deactivating_device_revokes_tokens_and_blocks_requests_with_specific_code(): void
    {
        $cashier = User::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Kasir',
            'email' => 'kasir@example.com',
            'password' => 'password',
            'role' => User::ROLE_CASHIER,
            'status' => User::STATUS_ACTIVE,
        ]);

        $ownerToken = $this->login(device: ['device_id' => 'device-owner-1'])->json('data.token');
        $cashierToken = $this->login('kasir@example.com', ['device_id' => 'device-kasir-1'])
            ->assertOk()
            ->json('data.token');
        $kasirDevice = Device::query()->where('client_id', 'device-kasir-1')->firstOrFail();

        $this->app['auth']->forgetGuards();
        $this->withToken($cashierToken)->getJson('/api/auth/me')->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withToken($ownerToken)
            ->postJson("/api/devices/{$kasirDevice->id}/deactivate")
            ->assertOk()
            ->assertJsonPath('data.status', 'inactive');

        $this->assertSame(0, \DB::table('personal_access_tokens')->where('device_id', $kasirDevice->id)->count());
        $this->assertSame(1, \DB::table('personal_access_tokens')->where('tokenable_id', $this->owner->id)->count());

        // Token dicabut: tanpa header perangkat -> 401 biasa.
        $this->app['auth']->forgetGuards();
        $this->withToken($cashierToken)->getJson('/api/auth/me')->assertUnauthorized();

        // Perangkat nonaktif dengan header perangkat -> kode khas, bukan 401/403 peran.
        $this->app['auth']->forgetGuards();
        $this->withToken($cashierToken)
            ->withHeader('X-Device-Id', 'device-kasir-1')
            ->getJson('/api/auth/me')
            ->assertStatus(423)
            ->assertJsonPath('code', 'device_disabled')
            ->assertJsonPath('message', 'Perangkat dinonaktifkan, hubungi pemilik.');

        // Perangkat nonaktif juga tidak bisa membuat transaksi baru.
        $this->app['auth']->forgetGuards();
        $this->withToken($cashierToken)
            ->withHeader('X-Device-Id', 'device-kasir-1')
            ->postJson('/api/transactions', [])
            ->assertStatus(423)
            ->assertJsonPath('code', 'device_disabled');

        // Pemilik mengaktifkan kembali: login ulang berhasil, token lama tetap dicabut.
        $this->app['auth']->forgetGuards();
        $this->withToken($ownerToken)
            ->postJson("/api/devices/{$kasirDevice->id}/activate")
            ->assertOk()
            ->assertJsonPath('data.status', 'active');

        $this->app['auth']->forgetGuards();
        $this->withToken($cashierToken)->getJson('/api/auth/me')->assertUnauthorized();

        $newCashierToken = $this->login('kasir@example.com', ['device_id' => 'device-kasir-1'])
            ->assertOk()
            ->json('data.token');

        $this->app['auth']->forgetGuards();
        $this->withToken($newCashierToken)
            ->withHeader('X-Device-Id', 'device-kasir-1')
            ->getJson('/api/auth/me')
            ->assertOk();

        $this->assertSame(Device::STATUS_ACTIVE, $kasirDevice->fresh()->status);
        $this->assertSame($cashier->id, $kasirDevice->fresh()->user_id);
    }

    public function test_owner_cannot_deactivate_or_delete_own_current_device(): void
    {
        $ownerToken = $this->login(device: ['device_id' => 'device-owner-1'])->json('data.token');
        $ownerDevice = Device::query()->where('client_id', 'device-owner-1')->firstOrFail();

        $this->withToken($ownerToken)
            ->postJson("/api/devices/{$ownerDevice->id}/deactivate")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->withToken($ownerToken)
            ->deleteJson("/api/devices/{$ownerDevice->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['device']);

        $this->assertSame(Device::STATUS_ACTIVE, $ownerDevice->fresh()->status);
        $this->assertNotNull(Device::find($ownerDevice->id));
    }

    public function test_delete_device_requires_unused_device(): void
    {
        $ownerToken = $this->login(device: ['device_id' => 'device-owner-1'])->json('data.token');
        $this->login('owner@example.com', ['device_id' => 'device-kasir-1'])->assertOk();
        $kasirDevice = Device::query()->where('client_id', 'device-kasir-1')->firstOrFail();

        // Masih punya token aktif.
        $this->withToken($ownerToken)
            ->deleteJson("/api/devices/{$kasirDevice->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['device']);

        // Nonaktifkan mencabut token, lalu boleh dihapus.
        $this->withToken($ownerToken)
            ->postJson("/api/devices/{$kasirDevice->id}/deactivate")
            ->assertOk();

        $this->withToken($ownerToken)
            ->deleteJson("/api/devices/{$kasirDevice->id}")
            ->assertOk()
            ->assertJsonPath('message', 'Perangkat berhasil dihapus.');

        $this->assertNull(Device::find($kasirDevice->id));
    }

    public function test_authenticated_requests_update_last_active_at_at_most_once_per_minute(): void
    {
        $token = $this->login(device: ['device_id' => 'device-owner-1'])->json('data.token');
        $device = Device::query()->where('client_id', 'device-owner-1')->firstOrFail();

        $past = now()->subMinutes(5);
        $device->forceFill(['last_active_at' => $past])->save();
        $this->owner->forceFill(['last_active_at' => $past])->save();

        $this->travel(10)->seconds();
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertOk();

        $firstDeviceTime = $device->fresh()->last_active_at;
        $firstUserTime = $this->owner->fresh()->last_active_at;
        $this->assertTrue($firstDeviceTime->greaterThan($past));
        $this->assertTrue($firstUserTime->greaterThan($past));

        $this->travel(30)->seconds();
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertOk();

        $this->assertTrue($firstDeviceTime->equalTo($device->fresh()->last_active_at));
        $this->assertTrue($firstUserTime->equalTo($this->owner->fresh()->last_active_at));

        $this->travel(61)->seconds();
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertOk();

        $this->assertTrue($device->fresh()->last_active_at->greaterThan($firstDeviceTime));
        $this->assertTrue($this->owner->fresh()->last_active_at->greaterThan($firstUserTime));
    }

    public function test_old_schema_without_devices_table_keeps_existing_auth_flow_working(): void
    {
        Schema::dropIfExists('devices');

        $response = $this->login(device: [
            'device_id' => 'device-owner-1',
            'device_name' => 'Komputer Toko',
        ]);

        $response->assertOk();
        $token = $response->json('data.token');

        $this->app['auth']->forgetGuards();
        $this->withToken($token)
            ->withHeader('X-Device-Id', 'device-owner-1')
            ->getJson('/api/auth/me')
            ->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->postJson('/api/auth/logout')->assertOk();
    }
}

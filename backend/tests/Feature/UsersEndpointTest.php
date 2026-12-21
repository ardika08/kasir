<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UsersEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create(['name' => 'Toko A']);
        $this->owner = $this->authenticate($this->store->id, User::ROLE_OWNER, 'Pemilik');
    }

    public function test_owner_can_list_create_update_and_activate_users(): void
    {
        $existing = User::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Kasir Lama',
            'email' => 'lama@example.com',
            'role' => User::ROLE_CASHIER,
        ]);

        $otherStoreUser = User::factory()->create([
            'store_id' => Store::factory()->create()->id,
            'name' => 'Toko Lain',
            'email' => 'lain@example.com',
        ]);

        $this->getJson('/api/users')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonFragment(['email' => $existing->email])
            ->assertJsonMissing(['email' => $otherStoreUser->email]);

        $created = $this->postJson('/api/users', [
            'name' => 'Gudang Baru',
            'email' => 'gudang@example.com',
            'phone' => '0812-0000-1111',
            'role' => 'warehouse',
            'password' => 'sandi-awal-1',
        ]);

        $created->assertCreated()
            ->assertJsonPath('data.role', 'warehouse')
            ->assertJsonPath('data.status', 'invited')
            ->assertJsonPath('data.store_id', $this->store->id);

        $newId = $created->json('data.id');

        $this->patchJson("/api/users/{$newId}", [
            'name' => 'Gudang Diubah',
            'phone' => '0813-2222-3333',
            'role' => 'admin',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Gudang Diubah')
            ->assertJsonPath('data.phone', '0813-2222-3333')
            ->assertJsonPath('data.role', 'admin');

        $this->assertDatabaseMissing('users', ['email' => 'gudang@example.com', 'password' => 'sandi-awal-1']);

        $this->patchJson("/api/users/{$existing->id}", ['role' => 'admin'])
            ->assertOk()
            ->assertJsonPath('data.role', 'admin');
    }

    public function test_owner_can_deactivate_and_reset_password_with_token_revocation(): void
    {
        $staff = User::factory()->create([
            'store_id' => $this->store->id,
            'role' => User::ROLE_CASHIER,
        ]);
        $staff->createToken('HP')->plainTextToken;

        $this->postJson("/api/users/{$staff->id}/reset-password", [
            'password' => 'sandi-baru-123',
        ])->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertTrue(password_verify('sandi-baru-123', $staff->fresh()->password));

        $staff->createToken('HP 2')->plainTextToken;

        $this->postJson("/api/users/{$staff->id}/deactivate")
            ->assertOk()
            ->assertJsonPath('data.status', 'inactive');

        $this->assertDatabaseCount('personal_access_tokens', 0);

        $this->postJson("/api/users/{$staff->id}/activate")
            ->assertOk()
            ->assertJsonPath('data.status', 'active');
    }

    public function test_non_owner_roles_are_forbidden_from_users_endpoints(): void
    {
        foreach ([User::ROLE_ADMIN, User::ROLE_CASHIER, User::ROLE_WAREHOUSE] as $role) {
            $this->actingAs(User::factory()->create([
                'store_id' => $this->store->id,
                'role' => $role,
                'status' => User::STATUS_ACTIVE,
            ]), 'sanctum');

            $this->getJson('/api/users')->assertForbidden();
            $this->postJson('/api/users', [])->assertForbidden();
        }
    }

    public function test_owner_cannot_touch_users_of_another_store(): void
    {
        $other = User::factory()->create([
            'store_id' => Store::factory()->create()->id,
        ]);

        $this->patchJson("/api/users/{$other->id}", ['name' => 'Bajak'])->assertNotFound();
        $this->postJson("/api/users/{$other->id}/deactivate")->assertNotFound();
        $this->postJson("/api/users/{$other->id}/reset-password", ['password' => 'sandi-baru-123'])
            ->assertNotFound();
    }

    public function test_last_active_owner_cannot_be_deactivated_or_demoted(): void
    {
        $this->postJson("/api/users/{$this->owner->id}/deactivate")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->patchJson("/api/users/{$this->owner->id}", ['role' => 'admin'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role']);

        $this->assertSame(User::ROLE_OWNER, $this->owner->fresh()->role);
        $this->assertSame(User::STATUS_ACTIVE, $this->owner->fresh()->status);

        $secondOwner = User::factory()->create([
            'store_id' => $this->store->id,
            'role' => User::ROLE_OWNER,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->patchJson("/api/users/{$secondOwner->id}", ['role' => 'admin'])
            ->assertOk();
    }

    public function test_create_validates_unique_email_and_role(): void
    {
        User::factory()->create([
            'store_id' => $this->store->id,
            'email' => 'dipakai@example.com',
        ]);

        $this->postJson('/api/users', [
            'name' => '',
            'email' => 'dipakai@example.com',
            'role' => 'superadmin',
            'password' => '123',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'role', 'password']);
    }
}

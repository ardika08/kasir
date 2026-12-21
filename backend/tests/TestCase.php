<?php

namespace Tests;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Autentikasi pengguna uji dengan token Sanctum untuk store tertentu.
     *
     * Middleware tetap aktif; helper ini hanya menyiapkan pengguna + token
     * agar setiap request melewati auth:sanctum seperti klien nyata.
     */
    protected function authenticate(
        ?string $storeId = null,
        string $role = User::ROLE_OWNER,
        string $name = 'Andi',
    ): User {
        $storeId ??= Store::factory()->create()->id;

        $user = User::factory()->create([
            'store_id' => $storeId,
            'name' => $name,
            'role' => $role,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->actingAs($user, 'sanctum');

        return $user;
    }
}

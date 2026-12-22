<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class TokenLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        Carbon::setTestNow('2026-12-22 10:00:00');
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function makeUser(): User
    {
        return User::factory()->create([
            'store_id' => $this->store->id,
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
            'role' => User::ROLE_CASHIER,
            'status' => User::STATUS_ACTIVE,
        ]);
    }

    private function tokenRow(string $plainTextToken): PersonalAccessToken
    {
        return PersonalAccessToken::query()
            ->whereKey(explode('|', $plainTextToken, 2)[0])
            ->firstOrFail();
    }

    private function requestAs(string $plainTextToken): \Illuminate\Testing\TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($plainTextToken)->getJson('/api/auth/me');
    }

    public function test_login_sets_token_expiry_from_config(): void
    {
        config(['sanctum.token_expiration_days' => 30]);
        $this->makeUser();

        $response = $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
        ])->assertOk();

        $token = $this->tokenRow($response->json('data.token'));

        $this->assertNotNull($token->expires_at);
        $this->assertTrue($token->expires_at->equalTo(now()->addDays(30)));
        $this->assertSame(now()->addDays(30)->toIso8601String(), $response->json('data.token_expires_at'));
    }

    public function test_token_expiration_days_env_value_is_honored(): void
    {
        config(['sanctum.token_expiration_days' => 7]);
        $this->makeUser();

        $response = $this->postJson('/api/auth/login', [
            'email' => 'kasir@example.com',
            'password' => 'rahasia123',
        ])->assertOk();

        $token = $this->tokenRow($response->json('data.token'));
        $this->assertTrue($token->expires_at->equalTo(now()->addDays(7)));
    }

    public function test_sliding_expiry_renews_token_near_expiry(): void
    {
        $user = $this->makeUser();
        $issued = $user->createToken('HP');
        $token = $issued->accessToken;
        $token->forceFill(['expires_at' => now()->addDays(2)])->save();

        $this->requestAs($issued->plainTextToken)->assertOk();

        $refreshed = $token->fresh();
        $this->assertTrue($refreshed->expires_at->equalTo(now()->addDays(30)));
    }

    public function test_sliding_expiry_does_not_touch_token_with_long_remaining_life(): void
    {
        $user = $this->makeUser();
        $issued = $user->createToken('HP');
        $originalExpiry = now()->addDays(20)->startOfSecond();
        $issued->accessToken->forceFill(['expires_at' => $originalExpiry])->save();

        $this->requestAs($issued->plainTextToken)->assertOk();

        $this->assertTrue(
            $issued->accessToken->fresh()->expires_at->equalTo($originalExpiry),
            'Token yang masih lama tidak perlu diperpanjang.',
        );
    }

    public function test_expired_token_is_rejected_with_401(): void
    {
        $user = $this->makeUser();
        $issued = $user->createToken('HP');
        $issued->accessToken->forceFill(['expires_at' => now()->subMinute()])->save();

        $this->requestAs($issued->plainTextToken)->assertUnauthorized();
    }

    public function test_legacy_token_without_expiry_stays_valid_and_is_adopted(): void
    {
        $user = $this->makeUser();
        $issued = $user->createToken('HP Lama');
        $issued->accessToken->forceFill(['expires_at' => null])->save();

        $this->requestAs($issued->plainTextToken)->assertOk();

        $token = $issued->accessToken->fresh();
        $this->assertNotNull($token->expires_at);
        $this->assertTrue($token->expires_at->equalTo(now()->addDays(30)));
    }

    public function test_token_renewal_threshold_follows_configured_days(): void
    {
        config(['sanctum.token_expiration_days' => 9]);
        $user = $this->makeUser();
        $issued = $user->createToken('HP');
        // Ambang perpanjangan = floor(9/3) = 3 hari; sisa 2 hari harus diperpanjang.
        $issued->accessToken->forceFill(['expires_at' => now()->addDays(2)])->save();

        $this->requestAs($issued->plainTextToken)->assertOk();

        $this->assertTrue($issued->accessToken->fresh()->expires_at->equalTo(now()->addDays(9)));
    }
}

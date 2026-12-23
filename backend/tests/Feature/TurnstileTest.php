<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use App\Rules\Turnstile;
use App\Services\Security\TurnstileVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class TurnstileTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        Http::preventStrayRequests();
    }

    private function registerPayload(array $overrides = []): array
    {
        return [
            'name' => 'Sari Dewi',
            'store_name' => 'Toko Sari',
            'email' => 'sari@example.com',
            'password' => 'rahasia123',
            'password_confirmation' => 'rahasia123',
            'website' => '',
            ...$overrides,
        ];
    }

    private function enableTurnstile(): void
    {
        config(['services.turnstile.secret_key' => 'test-secret']);
    }

    public function test_register_skips_verification_when_secret_is_empty(): void
    {
        config(['services.turnstile.secret_key' => '']);

        $this->postJson('/api/auth/register', $this->registerPayload())
            ->assertCreated();

        Http::assertNothingSent();
    }

    public function test_forgot_password_skips_verification_when_secret_is_empty(): void
    {
        config(['services.turnstile.secret_key' => null]);

        $this->postJson('/api/auth/forgot-password', ['email' => 'siapa@example.com'])
            ->assertOk();

        Http::assertNothingSent();
    }

    public function test_register_rejects_missing_token_when_enabled(): void
    {
        $this->enableTurnstile();

        $this->postJson('/api/auth/register', $this->registerPayload())
            ->assertUnprocessable()
            ->assertJsonPath('errors.cf_turnstile_token.0', Turnstile::MESSAGE);

        Http::assertNothingSent();
        $this->assertDatabaseCount('stores', 0);
    }

    public function test_register_rejects_invalid_token(): void
    {
        $this->enableTurnstile();
        Http::fake([
            TurnstileVerifier::VERIFY_URL => Http::response([
                'success' => false,
                'error-codes' => ['invalid-input-response'],
            ]),
        ]);

        $this->postJson('/api/auth/register', $this->registerPayload(['cf_turnstile_token' => 'palsu']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.cf_turnstile_token.0', Turnstile::MESSAGE);

        $this->assertDatabaseCount('users', 0);
    }

    public function test_register_accepts_valid_token_and_sends_secret_token_and_client_ip(): void
    {
        $this->enableTurnstile();
        Http::fake([
            TurnstileVerifier::VERIFY_URL => Http::response(['success' => true]),
        ]);

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.7'])
            ->postJson('/api/auth/register', $this->registerPayload(['cf_turnstile_token' => 'token-valid']))
            ->assertCreated();

        $this->assertDatabaseHas('users', ['email' => 'sari@example.com']);

        Http::assertSent(function (Request $request) {
            return $request->url() === TurnstileVerifier::VERIFY_URL
                && $request->method() === 'POST'
                && $request['secret'] === 'test-secret'
                && $request['response'] === 'token-valid'
                && $request['remoteip'] === '203.0.113.7';
        });
    }

    public function test_network_error_fails_closed(): void
    {
        $this->enableTurnstile();
        Http::fake(function () {
            throw new ConnectionException('timeout');
        });

        $this->postJson('/api/auth/register', $this->registerPayload(['cf_turnstile_token' => 'token-valid']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.cf_turnstile_token.0', Turnstile::MESSAGE);
    }

    public function test_siteverify_server_error_fails_closed(): void
    {
        $this->enableTurnstile();
        Http::fake([
            TurnstileVerifier::VERIFY_URL => Http::response('bad gateway', 502),
        ]);

        $this->postJson('/api/auth/forgot-password', [
            'email' => 'siapa@example.com',
            'cf_turnstile_token' => 'token-valid',
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.cf_turnstile_token.0', Turnstile::MESSAGE);
    }

    public function test_forgot_password_rejects_invalid_and_accepts_valid_token(): void
    {
        $this->enableTurnstile();
        $store = Store::create(['name' => 'Toko Uji', 'timezone' => 'Asia/Jakarta']);
        User::create([
            'store_id' => $store->id,
            'name' => 'Pemilik',
            'email' => 'pemilik@example.com',
            'password' => 'rahasia123',
            'role' => User::ROLE_OWNER,
            'status' => User::STATUS_ACTIVE,
        ]);

        Http::fake([
            TurnstileVerifier::VERIFY_URL => Http::sequence()
                ->push(['success' => false])
                ->push(['success' => true]),
        ]);

        $this->postJson('/api/auth/forgot-password', [
            'email' => 'pemilik@example.com',
            'cf_turnstile_token' => 'salah',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['cf_turnstile_token']);

        Notification::assertNothingSent();

        $this->postJson('/api/auth/forgot-password', [
            'email' => 'pemilik@example.com',
            'cf_turnstile_token' => 'benar',
        ])->assertOk();

        Http::assertSentCount(2);
    }

    public function test_overlong_token_is_rejected_without_calling_cloudflare(): void
    {
        $this->enableTurnstile();

        $this->postJson('/api/auth/forgot-password', [
            'email' => 'siapa@example.com',
            'cf_turnstile_token' => str_repeat('a', 2049),
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['cf_turnstile_token']);

        Http::assertNothingSent();
    }
}

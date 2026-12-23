<?php

namespace Tests\Feature;

use App\Providers\AppServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use RuntimeException;
use Tests\TestCase;

class ProductionHardeningTest extends TestCase
{
    private const CLOUDFLARE_IP = '162.158.10.20';

    private const CLIENT_IP = '198.51.100.9';

    protected function setUp(): void
    {
        parent::setUp();

        Route::get('/__test/client', fn (Request $request) => response()->json([
            'ip' => $request->ip(),
            'secure' => $request->secure(),
            'host' => $request->getHost(),
        ]));
    }

    /**
     * Evaluasi config/trustedproxy.php dengan nilai env tertentu.
     */
    private function trustedProxiesFor(string $value): mixed
    {
        $previousServer = $_SERVER['TRUSTED_PROXIES'] ?? null;
        $previousEnv = $_ENV['TRUSTED_PROXIES'] ?? null;
        $_SERVER['TRUSTED_PROXIES'] = $value;
        $_ENV['TRUSTED_PROXIES'] = $value;

        try {
            return (require config_path('trustedproxy.php'))['proxies'];
        } finally {
            if ($previousServer === null) {
                unset($_SERVER['TRUSTED_PROXIES']);
            } else {
                $_SERVER['TRUSTED_PROXIES'] = $previousServer;
            }
            if ($previousEnv === null) {
                unset($_ENV['TRUSTED_PROXIES']);
            } else {
                $_ENV['TRUSTED_PROXIES'] = $previousEnv;
            }
        }
    }

    private function viaCloudflare(array $headers = []): \Illuminate\Testing\TestResponse
    {
        return $this->withServerVariables(['REMOTE_ADDR' => self::CLOUDFLARE_IP])
            ->getJson('/__test/client', [
                'X-Forwarded-For' => self::CLIENT_IP,
                'X-Forwarded-Proto' => 'https',
                ...$headers,
            ]);
    }

    public function test_trusted_proxies_env_parsing(): void
    {
        $this->assertNull($this->trustedProxiesFor(''));
        $this->assertSame('*', $this->trustedProxiesFor('*'));

        $cloudflare = $this->trustedProxiesFor('cloudflare, 127.0.0.1');
        $this->assertIsArray($cloudflare);
        $this->assertContains('162.158.0.0/15', $cloudflare);
        $this->assertContains('2606:4700::/32', $cloudflare);
        $this->assertContains('127.0.0.1', $cloudflare);

        $this->assertSame(['10.0.0.1', '10.0.0.2'], $this->trustedProxiesFor('10.0.0.1,10.0.0.2'));
    }

    public function test_forwarded_headers_are_ignored_by_default(): void
    {
        config(['trustedproxy.proxies' => null]);

        $this->viaCloudflare()
            ->assertOk()
            ->assertJsonPath('ip', self::CLOUDFLARE_IP)
            ->assertJsonPath('secure', false);
    }

    public function test_cloudflare_proxy_yields_real_client_ip_and_https(): void
    {
        config(['trustedproxy.proxies' => $this->trustedProxiesFor('cloudflare')]);

        $this->viaCloudflare()
            ->assertOk()
            ->assertJsonPath('ip', self::CLIENT_IP)
            ->assertJsonPath('secure', true);
    }

    public function test_spoofed_forwarded_for_prefix_and_host_are_not_trusted(): void
    {
        config(['trustedproxy.proxies' => $this->trustedProxiesFor('cloudflare')]);

        // Cloudflare menambahkan IP asli di ujung kanan header buatan klien.
        $this->viaCloudflare([
            'X-Forwarded-For' => '1.2.3.4, '.self::CLIENT_IP,
            'X-Forwarded-Host' => 'evil.example',
        ])
            ->assertOk()
            ->assertJsonPath('ip', self::CLIENT_IP)
            ->assertJsonPath('host', 'localhost');
    }

    public function test_non_proxy_caller_cannot_fake_its_ip(): void
    {
        config(['trustedproxy.proxies' => $this->trustedProxiesFor('cloudflare')]);

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.50'])
            ->getJson('/__test/client', ['X-Forwarded-For' => '9.9.9.9'])
            ->assertOk()
            ->assertJsonPath('ip', '203.0.113.50');
    }

    public function test_json_errors_hide_stack_trace_when_debug_is_off(): void
    {
        config(['app.debug' => false]);
        Route::get('/api/__test/boom', fn () => throw new RuntimeException('rahasia-internal-xyz'));

        $response = $this->getJson('/api/__test/boom');

        $response->assertStatus(500)
            ->assertExactJson(['message' => 'Server Error']);
        $this->assertStringNotContainsString('rahasia-internal-xyz', $response->getContent());
        $this->assertStringNotContainsString('trace', $response->getContent());
    }

    public function test_production_forces_https_urls(): void
    {
        $this->app['env'] = 'production';
        (new AppServiceProvider($this->app))->boot();

        $this->assertStringStartsWith('https://', url('/api/up'));
    }

    public function test_scheduler_registers_maintenance_commands(): void
    {
        $this->artisan('schedule:list')
            ->expectsOutputToContain('sanctum:prune-expired')
            ->expectsOutputToContain('auth:clear-resets')
            ->expectsOutputToContain('queue:prune-failed')
            ->assertSuccessful();
    }

    public function test_health_route_is_available(): void
    {
        $this->get('/up')->assertOk();
    }
}

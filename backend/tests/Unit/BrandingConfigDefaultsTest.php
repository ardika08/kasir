<?php

namespace Tests\Unit;

use Tests\TestCase;

class BrandingConfigDefaultsTest extends TestCase
{
    public function test_session_cookie_and_cache_prefix_defaults_do_not_depend_on_app_name(): void
    {
        $keys = ['APP_NAME', 'SESSION_COOKIE', 'CACHE_PREFIX'];
        $original = [];

        foreach ($keys as $key) {
            $original[$key] = [
                'server' => $_SERVER[$key] ?? null,
                'env' => $_ENV[$key] ?? null,
                'putenv' => getenv($key),
            ];
        }

        try {
            foreach (['KasirPro', 'KasirFlow', 'Laravel'] as $appName) {
                $this->setEnvironmentValue('APP_NAME', $appName);
                $this->setEnvironmentValue('SESSION_COOKIE', null);
                $this->setEnvironmentValue('CACHE_PREFIX', null);

                $session = require config_path('session.php');
                $cache = require config_path('cache.php');

                $this->assertSame('kasirpro-session', $session['cookie']);
                $this->assertSame('kasirpro-cache-', $cache['prefix']);
            }
        } finally {
            foreach ($original as $key => $values) {
                $this->restoreEnvironmentValue($key, $values);
            }
        }
    }

    private function setEnvironmentValue(string $key, ?string $value): void
    {
        if ($value === null) {
            unset($_SERVER[$key], $_ENV[$key]);
            putenv($key);

            return;
        }

        $_SERVER[$key] = $value;
        $_ENV[$key] = $value;
        putenv("{$key}={$value}");
    }

    /**
     * @param  array{server: ?string, env: ?string, putenv: string|false}  $values
     */
    private function restoreEnvironmentValue(string $key, array $values): void
    {
        if ($values['server'] === null) {
            unset($_SERVER[$key]);
        } else {
            $_SERVER[$key] = $values['server'];
        }

        if ($values['env'] === null) {
            unset($_ENV[$key]);
        } else {
            $_ENV[$key] = $values['env'];
        }

        if ($values['putenv'] === false) {
            putenv($key);
        } else {
            putenv("{$key}={$values['putenv']}");
        }
    }
}

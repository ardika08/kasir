<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DatabaseSeederProductionTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeder_refuses_to_run_in_production(): void
    {
        $this->app['env'] = 'production';

        try {
            (new DatabaseSeeder)->run();
            $this->fail('DatabaseSeeder seharusnya menolak berjalan di production.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('production', $exception->getMessage());
        }

        $this->assertSame(0, Store::query()->count());
        $this->assertSame(0, User::query()->count());
    }

    public function test_demo_seeder_runs_in_local_or_testing(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseHas('stores', ['id' => DatabaseSeeder::STORE_ID, 'name' => 'Warung Sinar Jaya']);
        $owner = User::query()->where('email', 'owner@warungsinarjaya.id')->firstOrFail();
        $this->assertNotNull($owner->email_verified_at);
        $this->assertDatabaseCount('users', 4);
        $this->assertDatabaseCount('products', 12);
    }

    public function test_demo_seeder_sets_catalog_slug_idempotently(): void
    {
        $this->seed(DatabaseSeeder::class);

        $slug = Store::query()->findOrFail(DatabaseSeeder::STORE_ID)->catalog_slug;
        $this->assertSame('warung-sinar-jaya', $slug);
        $this->getJson("/api/catalog/{$slug}")->assertOk();

        // Seeder dijalankan ulang: slug tidak berubah (tidak jadi "-2").
        $this->seed(DatabaseSeeder::class);
        $this->assertSame($slug, Store::query()->findOrFail(DatabaseSeeder::STORE_ID)->catalog_slug);
    }
}

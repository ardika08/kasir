<?php

namespace Tests\Feature;

use App\Models\Store;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class StoreCatalogSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_stores_have_catalog_slug_and_whatsapp_columns(): void
    {
        foreach (['catalog_slug', 'catalog_whatsapp_number', 'catalog_active'] as $column) {
            $this->assertTrue(
                Schema::hasColumn('stores', $column),
                "Kolom {$column} tidak ada pada tabel stores.",
            );
        }

        $indexes = collect(Schema::getIndexes('stores'));

        $this->assertTrue($indexes->contains(
            fn (array $index) => $index['unique'] === true
                && $index['columns'] === ['catalog_slug'],
        ));
    }

    public function test_store_can_save_catalog_settings(): void
    {
        $store = Store::factory()->create([
            'catalog_slug' => 'warung-sinar-jaya',
            'catalog_whatsapp_number' => '0812-7777-8888',
        ]);

        $store->refresh();

        $this->assertSame('warung-sinar-jaya', $store->catalog_slug);
        $this->assertSame('0812-7777-8888', $store->catalog_whatsapp_number);
        $this->assertTrue($store->catalog_active);
    }

    public function test_catalog_slug_must_be_unique_across_stores(): void
    {
        Store::factory()->create(['catalog_slug' => 'warung-sinar-jaya']);

        $this->expectException(QueryException::class);

        Store::factory()->create(['catalog_slug' => 'warung-sinar-jaya']);
    }

    public function test_multiple_stores_may_leave_catalog_slug_empty(): void
    {
        // Model kini selalu membuat slug; yang diuji di sini skemanya (unik tapi boleh kosong).
        $first = Store::factory()->create();
        $second = Store::factory()->create();
        Store::query()->whereKey([$first->id, $second->id])->update(['catalog_slug' => null]);

        $this->assertNull($first->fresh()->catalog_slug);
        $this->assertNull($second->fresh()->catalog_slug);
    }
}

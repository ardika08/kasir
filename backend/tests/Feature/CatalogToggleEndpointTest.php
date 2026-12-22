<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CatalogToggleEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create([
            'catalog_slug' => 'warung-sinar-jaya',
            'catalog_active' => true,
        ]);

        $this->product = Product::factory()->create([
            'store_id' => $this->store->id,
            'stock' => 10,
            'is_active' => true,
        ]);

        $this->authenticate($this->store->id);
    }

    public function test_it_disables_the_catalog_and_blocks_public_links(): void
    {
        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => false,
        ])
            ->assertOk()
            ->assertJsonPath('data.is_active', false)
            ->assertJsonPath('data.catalog_slug', 'warung-sinar-jaya')
            ->assertJsonPath('message', 'Katalog dinonaktifkan.');

        $this->assertFalse($this->store->fresh()->catalog_active);

        $this->getJson('/api/catalog/warung-sinar-jaya')
            ->assertNotFound()
            ->assertJsonPath('message', 'Katalog sedang tidak aktif.');

        $this->postJson('/api/catalog/warung-sinar-jaya/orders', $this->payload())
            ->assertNotFound()
            ->assertJsonPath('message', 'Katalog sedang tidak aktif.');

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_it_can_enable_the_catalog_again(): void
    {
        $this->store->forceFill(['catalog_active' => false])->save();

        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => true,
        ])
            ->assertOk()
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('message', 'Katalog diaktifkan.');

        $this->getJson('/api/catalog/warung-sinar-jaya')
            ->assertOk()
            ->assertJsonCount(1, 'data.products');

        $this->postJson('/api/catalog/warung-sinar-jaya/orders', $this->payload())
            ->assertCreated();
    }

    public function test_toggling_one_store_does_not_affect_another(): void
    {
        $other = Store::factory()->create([
            'catalog_slug' => 'toko-lain',
            'catalog_active' => true,
        ]);
        Product::factory()->create([
            'store_id' => $other->id,
            'stock' => 10,
        ]);

        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => false,
        ])->assertOk();

        $this->getJson('/api/catalog/toko-lain')->assertOk();
        $this->assertTrue($other->fresh()->catalog_active);
    }

    public function test_it_returns_catalog_whatsapp_fallback(): void
    {
        $this->store->forceFill([
            'phone' => '0812-3456-7890',
            'catalog_whatsapp_number' => '0812-7777-8888',
        ])->save();

        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => true,
        ])
            ->assertOk()
            ->assertJsonPath('data.whatsapp_number', '0812-7777-8888');
    }

    public function test_it_validates_toggle_payload(): void
    {
        $this->patchJson('/api/catalog/settings', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['is_active']);

        // Toko lain ditolak 404 sebelum validasi payload.
        $this->patchJson('/api/catalog/settings', [
            'store_id' => (string) Str::uuid(),
            'is_active' => true,
        ])
            ->assertNotFound();

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->patchJson('/api/catalog/settings', [
            'is_active' => true,
        ])->assertOk()
            ->assertJsonPath('data.is_active', true);

        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => 'aktif',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['is_active']);
    }

    public function test_it_updates_and_normalizes_catalog_whatsapp_number(): void
    {
        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => true,
            'whatsapp_number' => '+62 812-7777-8888',
        ])
            ->assertOk()
            ->assertJsonPath('data.whatsapp_number', '081277778888');

        $this->assertSame('081277778888', $this->store->fresh()->catalog_whatsapp_number);

        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => true,
            'whatsapp_number' => 'bukan nomor',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['whatsapp_number']);

        $this->store->forceFill(['phone' => '0812-3456-7890'])->save();

        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->store->id,
            'is_active' => true,
            'whatsapp_number' => '',
        ])
            ->assertOk()
            ->assertJsonPath('data.whatsapp_number', '0812-3456-7890');

        $this->assertNull($this->store->fresh()->catalog_whatsapp_number);
    }

    private function payload(): array
    {
        return [
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'items' => [['product_id' => $this->product->id, 'qty' => 1]],
        ];
    }
}

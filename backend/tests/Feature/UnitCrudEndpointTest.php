<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use App\Models\Unit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UnitCrudEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = $this->authenticate()->store_id;
    }

    public function test_it_lists_units_with_product_usage_count(): void
    {
        $pcs = Unit::where('store_id', $this->storeId)->where('abbreviation', 'pcs')->firstOrFail();

        Product::factory()->create([
            'store_id' => $this->storeId,
            'unit_id' => $pcs->id,
        ]);

        $response = $this->getJson('/api/units');

        $response->assertOk()
            ->assertJsonCount(8, 'data')
            ->assertJsonPath('meta.count', 8)
            ->assertJsonPath('data.0.name', 'Botol');

        $pcsData = collect($response->json('data'))->firstWhere('id', $pcs->id);
        $this->assertSame(1, $pcsData['products_count']);
    }

    public function test_it_creates_a_unit_and_normalizes_abbreviation(): void
    {
        $response = $this->postJson('/api/units', [
            'name' => 'Mililiter',
            'abbreviation' => ' ML ',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'Mililiter')
            ->assertJsonPath('data.abbreviation', 'ml')
            ->assertJsonPath('data.is_default', false)
            ->assertJsonPath('data.products_count', 0);

        $this->assertDatabaseHas('units', [
            'name' => 'Mililiter',
            'abbreviation' => 'ml',
        ]);
    }

    public function test_it_validates_unit_uniqueness_and_format(): void
    {
        $this->postJson('/api/units', [
            'name' => 'Pieces',
            'abbreviation' => 'pcs',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'abbreviation']);

        $this->postJson('/api/units', [
            'name' => 'Satuan Aneh',
            'abbreviation' => 'm l',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['abbreviation']);

        $this->postJson('/api/units', [
            'name' => '',
            'abbreviation' => 'terlalupanjang',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'abbreviation']);
    }

    public function test_it_shows_and_updates_a_unit(): void
    {
        $unit = Unit::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Dus',
            'abbreviation' => 'dus',
            'is_default' => false,
        ]);

        $this->getJson("/api/units/{$unit->id}")
            ->assertOk()
            ->assertJsonPath('data.name', 'Dus')
            ->assertJsonPath('data.products_count', 0);

        $this->putJson("/api/units/{$unit->id}", [
            'name' => 'Dus Besar',
            'abbreviation' => 'DUS',
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Dus Besar')
            ->assertJsonPath('data.abbreviation', 'dus');

        $other = Unit::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Lain',
            'abbreviation' => 'lain',
        ]);

        $this->putJson("/api/units/{$unit->id}", [
            'abbreviation' => 'lain',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['abbreviation']);

        $this->assertSame('dus', $unit->fresh()->abbreviation);
        $this->assertNotSame($unit->id, $other->id);
    }

    public function test_unit_name_and_abbreviation_are_unique_per_store_only(): void
    {
        $otherStore = Store::factory()->create();
        Unit::factory()->create([
            'store_id' => $otherStore->id,
            'name' => 'Mililiter',
            'abbreviation' => 'ml',
        ]);

        $this->postJson('/api/units', [
            'name' => 'Mililiter',
            'abbreviation' => 'ml',
        ])
            ->assertCreated()
            ->assertJsonPath('data.store_id', $this->storeId)
            ->assertJsonPath('data.abbreviation', 'ml');

        $this->postJson('/api/units', [
            'name' => 'Mililiter',
            'abbreviation' => 'ml',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'abbreviation']);
    }

    public function test_it_deletes_an_unused_unit(): void
    {
        $unit = Unit::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Unused',
            'abbreviation' => 'unq',
        ]);

        $this->deleteJson("/api/units/{$unit->id}")->assertNoContent();

        $this->assertDatabaseMissing('units', ['id' => $unit->id]);
    }

    public function test_it_rejects_deleting_a_unit_used_by_products(): void
    {
        $unit = Unit::where('store_id', $this->storeId)->where('abbreviation', 'pcs')->firstOrFail();

        Product::factory()->count(2)->create([
            'store_id' => $this->storeId,
            'unit_id' => $unit->id,
        ]);

        $response = $this->deleteJson("/api/units/{$unit->id}");

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['unit']);

        $this->assertStringContainsString(
            '2 produk',
            $response->json('errors.unit.0'),
        );

        $this->assertDatabaseHas('units', ['id' => $unit->id]);
    }
}

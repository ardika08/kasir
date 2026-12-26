<?php

namespace Tests\Feature;

use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Concerns\CreatesModifiers;
use Tests\TestCase;

class ModifierGroupEndpointTest extends TestCase
{
    use CreatesModifiers;
    use RefreshDatabase;

    private function product(string $storeId, string $name = 'Kopi Susu', int $price = 18_000): Product
    {
        return Product::factory()->create([
            'store_id' => $storeId,
            'name' => $name,
            'price' => $price,
            'stock' => 50,
        ]);
    }

    public function test_owner_can_create_list_update_and_delete_group_with_options(): void
    {
        $storeId = $this->authenticate()->store_id;
        $coffee = $this->product($storeId);

        $response = $this->postJson('/api/modifier-groups', [
            'name' => '  Extra  ',
            'min_select' => 0,
            'max_select' => 2,
            'options' => [
                ['name' => 'Extra Shot', 'price' => 5_000],
                ['name' => 'Boba', 'price' => 4_000, 'is_available' => false],
            ],
            'product_ids' => [$coffee->id],
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'Extra')
            ->assertJsonPath('data.min_select', 0)
            ->assertJsonPath('data.max_select', 2)
            ->assertJsonPath('data.sort_order', 1)
            ->assertJsonCount(2, 'data.options')
            ->assertJsonPath('data.options.0.name', 'Extra Shot')
            ->assertJsonPath('data.options.0.price', 5000)
            ->assertJsonPath('data.options.0.is_available', true)
            ->assertJsonPath('data.options.1.is_available', false)
            ->assertJsonPath('data.product_ids', [$coffee->id]);

        $groupId = $response->json('data.id');
        $shotId = $response->json('data.options.0.id');
        $bobaId = $response->json('data.options.1.id');

        $this->getJson('/api/modifier-groups')
            ->assertOk()
            ->assertJsonPath('meta.count', 1)
            ->assertJsonPath('data.0.id', $groupId)
            ->assertJsonPath('data.0.product_ids', [$coffee->id]);

        $this->getJson("/api/products/{$coffee->id}")
            ->assertOk()
            ->assertJsonPath('data.modifier_group_ids', [$groupId]);

        // Sinkron penuh: Boba tidak dikirim -> dihapus, opsi baru ditambahkan.
        $this->patchJson("/api/modifier-groups/{$groupId}", [
            'name' => 'Tambahan',
            'options' => [
                ['id' => $shotId, 'name' => 'Extra Shot', 'price' => 6_000],
                ['name' => 'Keju', 'price' => 3_000],
            ],
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Tambahan')
            ->assertJsonCount(2, 'data.options')
            ->assertJsonPath('data.options.0.id', $shotId)
            ->assertJsonPath('data.options.0.price', 6000)
            ->assertJsonPath('data.options.1.name', 'Keju')
            // product_ids tidak dikirim -> tidak berubah.
            ->assertJsonPath('data.product_ids', [$coffee->id]);

        $this->assertSoftDeleted('modifier_options', ['id' => $bobaId]);

        $this->deleteJson("/api/modifier-groups/{$groupId}")
            ->assertOk()
            ->assertJsonPath('data.status', 'deleted');

        $this->assertSoftDeleted('modifier_groups', ['id' => $groupId]);
        $this->assertDatabaseMissing('product_modifier_groups', ['modifier_group_id' => $groupId]);
        $this->getJson('/api/modifier-groups')->assertOk()->assertJsonPath('meta.count', 0);
        $this->getJson("/api/products/{$coffee->id}")->assertJsonPath('data.modifier_group_ids', []);

        // Nama grup yang dihapus boleh dipakai lagi.
        $this->postJson('/api/modifier-groups', ['name' => 'Tambahan', 'options' => []])->assertCreated();
    }

    public function test_validation_rules_for_group(): void
    {
        $storeId = $this->authenticate()->store_id;
        $this->modifierGroup($storeId, 'Level Pedas', 1, 1, [['Level 1', 0]]);

        $this->postJson('/api/modifier-groups', ['name' => 'level pedas'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->postJson('/api/modifier-groups', ['name' => 'Topping', 'min_select' => 3, 'max_select' => 2])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['min_select']);

        $this->postJson('/api/modifier-groups', ['name' => 'Topping', 'max_select' => 0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['max_select']);

        $tooMany = array_map(fn ($i) => ['name' => "Opsi {$i}", 'price' => 0], range(1, ModifierGroup::MAX_OPTIONS_PER_GROUP + 1));
        $this->postJson('/api/modifier-groups', ['name' => 'Topping', 'options' => $tooMany])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['options']);

        $this->postJson('/api/modifier-groups', [
            'name' => 'Topping',
            'options' => [['name' => 'Keju', 'price' => -1]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['options.0.price']);

        $this->postJson('/api/modifier-groups', [
            'name' => 'Topping',
            'options' => [['name' => 'Keju'], ['name' => 'keju']],
        ])->assertUnprocessable()->assertJsonValidationErrors(['options.1.name']);

        // max_select boleh lebih dari jumlah opsi saat simpan.
        $this->postJson('/api/modifier-groups', [
            'name' => 'Topping',
            'max_select' => 5,
            'options' => [['name' => 'Keju']],
        ])->assertCreated();
    }

    public function test_cashier_can_read_and_toggle_availability_but_not_manage(): void
    {
        $storeId = Store::factory()->create()->id;
        $group = $this->modifierGroup($storeId, 'Topping', 0, 3, [['Keju', 3_000]]);
        $option = $this->option($group, 'Keju');
        $this->authenticate($storeId, User::ROLE_CASHIER);

        $this->getJson('/api/modifier-groups')->assertOk()->assertJsonCount(1, 'data');
        $this->postJson('/api/modifier-groups', ['name' => 'Baru'])->assertForbidden();
        $this->patchJson("/api/modifier-groups/{$group->id}", ['name' => 'Ubah'])->assertForbidden();
        $this->deleteJson("/api/modifier-groups/{$group->id}")->assertForbidden();

        $before = $group->fresh()->updated_at;
        $this->travel(5)->seconds();

        $this->patchJson("/api/modifier-options/{$option->id}/availability", ['is_available' => false])
            ->assertOk()
            ->assertJsonPath('data.is_available', false);

        $this->assertFalse($option->fresh()->is_available);
        // Grup ikut diperbarui agar /sync/pull mengirim ulang opsi.
        $this->assertTrue($group->fresh()->updated_at->gt($before));

        $this->patchJson("/api/modifier-options/{$option->id}/availability", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['is_available']);
    }

    public function test_warehouse_can_manage_groups(): void
    {
        $this->authenticate(null, User::ROLE_WAREHOUSE);

        $this->postJson('/api/modifier-groups', ['name' => 'Ukuran', 'options' => [['name' => 'Besar', 'price' => 2_000]]])
            ->assertCreated();
    }

    public function test_store_isolation_for_groups_options_and_products(): void
    {
        $otherStore = Store::factory()->create()->id;
        $foreignGroup = $this->modifierGroup($otherStore, 'Topping', 0, 1, [['Keju', 0]]);
        $foreignOption = $this->option($foreignGroup, 'Keju');
        $foreignProduct = $this->product($otherStore);

        $storeId = $this->authenticate()->store_id;
        $ownProduct = $this->product($storeId);
        $ownGroup = $this->modifierGroup($storeId, 'Level', 1, 1, [['Normal', 0]]);

        $this->getJson('/api/modifier-groups')->assertOk()->assertJsonPath('meta.count', 1);
        $this->patchJson("/api/modifier-groups/{$foreignGroup->id}", ['name' => 'Ambil'])->assertNotFound();
        $this->deleteJson("/api/modifier-groups/{$foreignGroup->id}")->assertNotFound();
        $this->patchJson("/api/modifier-options/{$foreignOption->id}/availability", ['is_available' => false])
            ->assertNotFound();

        // Nama sama di toko lain tidak bentrok.
        $this->postJson('/api/modifier-groups', ['name' => 'Topping'])->assertCreated();

        $this->postJson('/api/modifier-groups', ['name' => 'Ukuran', 'product_ids' => [$foreignProduct->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['product_ids']);

        // Opsi milik grup toko lain tidak bisa "diambil" lewat id.
        $this->patchJson("/api/modifier-groups/{$ownGroup->id}", [
            'options' => [['id' => $foreignOption->id, 'name' => 'Curian']],
        ])->assertUnprocessable()->assertJsonValidationErrors(['options.0.id']);

        $this->patchJson("/api/products/{$ownProduct->id}", ['modifier_group_ids' => [$foreignGroup->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['modifier_group_ids']);

        $this->assertDatabaseMissing('product_modifier_groups', ['modifier_group_id' => $foreignGroup->id]);
        $this->assertSame('Keju', $foreignOption->fresh()->name);
    }

    public function test_product_endpoints_attach_reorder_and_detach_groups(): void
    {
        $storeId = $this->authenticate()->store_id;
        $level = $this->modifierGroup($storeId, 'Level Gula', 1, 1, [['Normal', 0]]);
        $extra = $this->modifierGroup($storeId, 'Extra', 0, 2, [['Extra Shot', 5_000]]);

        $created = $this->postJson('/api/products', [
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'modifier_group_ids' => [$extra->id, $level->id],
        ])->assertCreated()
            ->assertJsonPath('data.modifier_group_ids', [$extra->id, $level->id]);

        $productId = $created->json('data.id');

        // Tanpa modifier_group_ids: tidak berubah.
        $this->patchJson("/api/products/{$productId}", ['name' => 'Kopi Susu Aren'])
            ->assertOk()
            ->assertJsonPath('data.modifier_group_ids', [$extra->id, $level->id]);

        $this->patchJson("/api/products/{$productId}", ['modifier_group_ids' => [$level->id, $extra->id]])
            ->assertOk()
            ->assertJsonPath('data.modifier_group_ids', [$level->id, $extra->id]);

        $this->patchJson("/api/products/{$productId}", ['modifier_group_ids' => null])
            ->assertOk()
            ->assertJsonPath('data.modifier_group_ids', [$level->id, $extra->id]);

        $this->patchJson("/api/products/{$productId}", ['modifier_group_ids' => []])
            ->assertOk()
            ->assertJsonPath('data.modifier_group_ids', []);

        $this->patchJson("/api/products/{$productId}", ['modifier_group_ids' => [(string) Str::uuid()]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['modifier_group_ids']);

        $this->patchJson("/api/products/{$productId}", ['modifier_group_ids' => [$level->id, $level->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['modifier_group_ids.0']);

        $this->getJson('/api/products')
            ->assertOk()
            ->assertJsonPath('data.0.modifier_group_ids', []);
    }

    public function test_deleting_group_soft_deletes_options(): void
    {
        $storeId = $this->authenticate()->store_id;
        $group = $this->modifierGroup($storeId, 'Topping', 0, 1, [['Keju', 0], ['Coklat', 0]]);

        $this->deleteJson("/api/modifier-groups/{$group->id}")->assertOk();

        $this->assertSame(0, ModifierOption::query()->where('modifier_group_id', $group->id)->count());
        $this->assertSame(2, ModifierOption::withTrashed()->where('modifier_group_id', $group->id)->count());
    }
}

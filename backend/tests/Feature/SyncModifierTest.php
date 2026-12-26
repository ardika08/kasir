<?php

namespace Tests\Feature;

use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use App\Models\OpenBill;
use App\Models\Product;
use App\Models\Store;
use App\Models\TransactionItem;
use App\Models\User;
use App\Services\Catalog\ModifierGroupService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Concerns\CreatesModifiers;
use Tests\TestCase;

class SyncModifierTest extends TestCase
{
    use CreatesModifiers;
    use RefreshDatabase;

    private string $storeId;

    private Product $coffee;

    private ModifierGroup $sugar;

    private ModifierGroup $extra;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = Store::factory()->create()->id;
        $this->coffee = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 20,
        ]);
        $this->sugar = $this->modifierGroup($this->storeId, 'Level Gula', 1, 1, [['Normal', 0], ['Less Sugar', 0]]);
        $this->extra = $this->modifierGroup($this->storeId, 'Extra', 0, 2, [['Extra Shot', 5_000], ['Boba', 4_000]]);
        $this->attachGroups($this->coffee, $this->sugar, $this->extra);
    }

    public function test_pull_includes_modifier_groups_for_cashier(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);

        $response = $this->getJson('/api/sync/pull')->assertOk();

        $groups = collect($response->json('data.modifier_groups'))->keyBy('name');
        $this->assertCount(2, $groups);
        $this->assertSame([$this->coffee->id], $groups['Extra']['product_ids']);
        $this->assertSame(['Extra Shot', 'Boba'], array_column($groups['Extra']['options'], 'name'));
        $this->assertSame(5000, $groups['Extra']['options'][0]['price']);
        $this->assertSame([], $response->json('data.deleted_modifier_groups'));
        $this->assertSame(2, $response->json('meta.counts.modifier_groups'));

        $product = collect($response->json('data.products'))->firstWhere('id', $this->coffee->id);
        $this->assertSame([$this->sugar->id, $this->extra->id], $product['modifier_group_ids']);
    }

    public function test_pull_reports_deleted_groups_after_cursor(): void
    {
        $this->authenticate($this->storeId);
        $cursor = $this->getJson('/api/sync/pull')->assertOk()->json('meta.next_cursor');

        $this->travel(2)->seconds();
        app(ModifierGroupService::class)->delete($this->extra);

        $response = $this->getJson('/api/sync/pull?since='.urlencode($cursor))->assertOk();

        $this->assertSame([$this->extra->id], $response->json('data.deleted_modifier_groups'));
        $deleted = collect($response->json('data.modifier_groups'))->firstWhere('id', $this->extra->id);
        $this->assertNotNull($deleted['deleted_at']);
        // Produk yang kehilangan grup ikut dikirim ulang.
        $product = collect($response->json('data.products'))->firstWhere('id', $this->coffee->id);
        $this->assertSame([$this->sugar->id], $product['modifier_group_ids']);
    }

    public function test_offline_transaction_with_deleted_option_is_accepted_with_client_snapshot(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);

        $boba = $this->option($this->extra, 'Boba');
        // Setelah transaksi offline terjadi, opsi & grup dihapus dan Level Gula jadi wajib 1.
        app(ModifierGroupService::class)->delete($this->extra);

        $transactionId = (string) Str::uuid();
        $payload = [
            'transactions' => [[
                'id' => $transactionId,
                'items' => [[
                    'product_id' => $this->coffee->id,
                    'qty' => 2,
                    'unit_price' => 18_000,
                    // Tidak memilih Level Gula (wajib) dan memakai opsi terhapus: tetap diterima.
                    'modifiers' => [[
                        'option_id' => $boba->id,
                        'group_id' => $this->extra->id,
                        'option_name' => 'Boba Brown Sugar',
                        'group_name' => 'Extra',
                        'price' => 4_500,
                    ]],
                ]],
                'payments' => [['method' => 'cash', 'amount' => 45_000]],
            ]],
        ];

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'created');

        $item = TransactionItem::query()->firstOrFail();
        $this->assertSame('22500.00', $item->unit_price);
        $this->assertSame('18000.00', $item->base_unit_price);
        $this->assertSame('4500.00', $item->modifiers_total);
        $this->assertSame('Boba Brown Sugar', $item->modifiers[0]['option_name']);
        $this->assertEquals(4500, $item->modifiers[0]['price']);
        $this->assertEquals(18, (float) $this->coffee->fresh()->stock);

        // Idempoten: kirim ulang tidak membuat transaksi/stok ganda.
        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.transactions.0.status', 'existing');

        $this->assertDatabaseCount('transactions', 1);
        $this->assertEquals(18, (float) $this->coffee->fresh()->stock);
    }

    public function test_offline_unavailable_option_is_accepted_and_server_price_used_when_missing(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $shot = $this->option($this->extra, 'Extra Shot');
        $shot->update(['is_available' => false]);

        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [[
                    'product_id' => $this->coffee->id,
                    'qty' => 1,
                    'modifiers' => [
                        $this->pick($this->sugar, 'Normal'),
                        $this->pick($this->extra, 'Extra Shot'),
                    ],
                ]],
                'payments' => [['method' => 'cash', 'amount' => 23_000]],
            ]],
        ])->assertOk()->assertJsonPath('data.transactions.0.status', 'created');

        $item = TransactionItem::query()->firstOrFail();
        $this->assertSame('23000.00', $item->unit_price);
        $this->assertSame('Extra Shot', $item->modifiers[1]['option_name']);
    }

    public function test_offline_option_from_another_store_is_rejected(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $foreign = $this->modifierGroup(Store::factory()->create()->id, 'Topping', 0, 1, [['Keju', 0]]);

        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'items' => [[
                    'product_id' => $this->coffee->id,
                    'qty' => 1,
                    'modifiers' => [$this->pick($foreign, 'Keju')],
                ]],
                'payments' => [['method' => 'cash', 'amount' => 18_000]],
            ]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['transactions.0.items.0.modifiers.0.option_id']);

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_offline_open_bill_with_modifiers_is_idempotent_and_updates_on_change(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $billId = (string) Str::uuid();
        $bill = fn (array $modifiers) => [
            'open_bills' => [[
                'id' => $billId,
                'customer_name' => 'Meja 1',
                'items' => [['product_id' => $this->coffee->id, 'qty' => 1, 'modifiers' => $modifiers]],
            ]],
        ];

        $first = [$this->pick($this->sugar, 'Normal'), $this->pick($this->extra, 'Boba')];

        $this->postJson('/api/sync/push', $bill($first))->assertOk()->assertJsonPath('data.open_bills.0.status', 'created');
        $this->postJson('/api/sync/push', $bill($first))->assertOk()->assertJsonPath('data.open_bills.0.status', 'existing');
        $this->postJson('/api/sync/push', $bill([$this->pick($this->sugar, 'Normal')]))
            ->assertOk()
            ->assertJsonPath('data.open_bills.0.status', 'updated');

        $this->assertEquals(18_000, (float) OpenBill::query()->findOrFail($billId)->total);

        // Bayar open bill offline: snapshot ikut ke transaksi.
        $this->postJson('/api/sync/push', [
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'open_bill_id' => $billId,
                'items' => [['product_id' => $this->coffee->id, 'qty' => 1, 'modifiers' => $first]],
                'payments' => [['method' => 'cash', 'amount' => 22_000]],
            ]],
        ])->assertOk()->assertJsonPath('data.transactions.0.status', 'created');

        $item = TransactionItem::query()->firstOrFail();
        $this->assertSame('22000.00', $item->unit_price);
        $this->assertCount(2, $item->modifiers);
    }

    public function test_cashier_cannot_push_modifier_groups(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);

        $this->postJson('/api/sync/push', [
            'modifier_groups' => [[
                'id' => (string) Str::uuid(),
                'name' => 'Topping',
                'options' => [],
            ]],
        ])->assertForbidden();

        $this->postJson('/api/sync/push', ['deleted_modifier_groups' => [$this->extra->id]])->assertForbidden();
        $this->assertNotSoftDeleted('modifier_groups', ['id' => $this->extra->id]);
    }

    public function test_owner_pushes_groups_with_products_idempotently_and_deletes(): void
    {
        $this->authenticate($this->storeId);
        $groupId = (string) Str::uuid();
        $productId = (string) Str::uuid();
        $optionId = (string) Str::uuid();

        $payload = [
            'modifier_groups' => [[
                'id' => $groupId,
                'name' => 'Ukuran',
                'min_select' => 1,
                'max_select' => 1,
                'options' => [['id' => $optionId, 'name' => 'Besar', 'price' => 3_000]],
                // Produk baru di push yang sama.
                'product_ids' => [$productId],
            ]],
            'products' => [[
                'id' => $productId,
                'name' => 'Es Teh',
                'price' => 8_000,
                'stock' => 5,
                'modifier_group_ids' => [$groupId],
            ]],
        ];

        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.modifier_groups.0.status', 'created');

        $this->assertDatabaseHas('modifier_options', ['id' => $optionId, 'modifier_group_id' => $groupId, 'store_id' => $this->storeId]);
        $this->assertDatabaseHas('product_modifier_groups', ['product_id' => $productId, 'modifier_group_id' => $groupId]);

        unset($payload['products']);
        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.modifier_groups.0.status', 'existing');

        $payload['modifier_groups'][0]['options'][0]['price'] = 4_000;
        $this->postJson('/api/sync/push', $payload)
            ->assertOk()
            ->assertJsonPath('data.modifier_groups.0.status', 'updated');
        $this->assertEquals(4_000, (float) ModifierOption::query()->findOrFail($optionId)->price);

        $this->postJson('/api/sync/push', ['deleted_modifier_groups' => [$groupId]])
            ->assertOk()
            ->assertJsonPath('data.deleted_modifier_groups.0.status', 'deleted');
        $this->assertSoftDeleted('modifier_groups', ['id' => $groupId]);

        // Produk offline yang masih menunjuk grup terhapus tidak memacetkan antrean.
        $this->postJson('/api/sync/push', [
            'products' => [[
                'id' => $productId,
                'name' => 'Es Teh',
                'price' => 8_000,
                'modifier_group_ids' => [$groupId, $this->sugar->id],
            ]],
        ])->assertOk();
        $this->assertSame(
            [$this->sugar->id],
            Product::query()->findOrFail($productId)->modifierGroups->pluck('id')->all(),
        );
    }

    public function test_push_rejects_foreign_group_ids(): void
    {
        $this->authenticate($this->storeId);
        $foreign = $this->modifierGroup(Store::factory()->create()->id, 'Topping', 0, 1, [['Keju', 0]]);

        $this->postJson('/api/sync/push', [
            'products' => [[
                'id' => $this->coffee->id,
                'name' => 'Kopi Susu',
                'price' => 18_000,
                'modifier_group_ids' => [$foreign->id],
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['products.0.modifier_group_ids']);

        $this->postJson('/api/sync/push', [
            'modifier_groups' => [[
                'id' => $foreign->id,
                'name' => 'Ambil Alih',
                'options' => [],
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['modifier_groups.0.id']);
    }

    public function test_order_only_sync_updates_sort_without_overwriting_newer_name(): void
    {
        $this->authenticate($this->storeId);

        // Perangkat lain mengganti nama grup lebih dulu.
        $this->patchJson("/api/modifier-groups/{$this->extra->id}", ['name' => 'Topping Baru'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Topping Baru');

        // Perangkat basi mengirim urutan saja (tanpa name/options/min/max/product_ids).
        $this->postJson('/api/sync/push', [
            'modifier_groups' => [[
                'id' => $this->extra->id,
                'sort_order' => 7,
            ]],
        ])->assertOk()
            ->assertJsonPath('data.modifier_groups.0.status', 'updated');

        $fresh = ModifierGroup::with('options')->findOrFail($this->extra->id);
        $this->assertSame('Topping Baru', $fresh->name);
        $this->assertSame(7, (int) $fresh->sort_order);
        $this->assertSame(2, $fresh->options()->count());
    }

    public function test_order_only_sync_does_not_restore_deleted_group(): void
    {
        $this->authenticate($this->storeId);

        $this->deleteJson("/api/modifier-groups/{$this->extra->id}")->assertOk();

        $this->postJson('/api/sync/push', [
            'modifier_groups' => [[
                'id' => $this->extra->id,
                'sort_order' => 1,
            ]],
        ])->assertOk()
            ->assertJsonPath('data.modifier_groups.0.status', 'missing');

        $this->assertSoftDeleted('modifier_groups', ['id' => $this->extra->id]);
        $this->assertSame(0, ModifierGroup::query()->whereKey($this->extra->id)->count());
    }

    public function test_order_only_sync_does_not_create_missing_group(): void
    {
        $this->authenticate($this->storeId);
        $groupId = (string) Str::uuid();

        $this->postJson('/api/sync/push', [
            'modifier_groups' => [[
                'id' => $groupId,
                'sort_order' => 2,
            ]],
        ])->assertOk()
            ->assertJsonPath('data.modifier_groups.0.status', 'missing');

        $this->assertDatabaseMissing('modifier_groups', ['id' => $groupId]);
    }

    public function test_payload_with_is_sample_is_full_upsert_and_requires_name(): void
    {
        $this->authenticate($this->storeId);
        $groupId = (string) Str::uuid();

        $this->postJson('/api/sync/push', [
            'modifier_groups' => [[
                'id' => $groupId,
                'is_sample' => true,
                'sort_order' => 2,
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['modifier_groups.0.name']);

        $this->assertDatabaseMissing('modifier_groups', ['id' => $groupId]);
    }

    public function test_full_sync_without_name_for_new_group_is_rejected(): void
    {
        $this->authenticate($this->storeId);
        $groupId = (string) Str::uuid();

        $this->postJson('/api/sync/push', [
            'modifier_groups' => [[
                'id' => $groupId,
                'options' => [['id' => (string) Str::uuid(), 'name' => 'Sambal', 'price' => 0]],
            ]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['modifier_groups.0.name']);

        $this->assertDatabaseMissing('modifier_groups', ['id' => $groupId]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use App\Models\OpenBill;
use App\Models\Order;
use App\Models\Product;
use App\Models\Store;
use App\Models\TransactionItem;
use App\Models\Unit;
use App\Models\User;
use App\Services\Catalog\ModifierGroupService;
use App\Services\Catalog\OrderConversionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Tests\Concerns\CreatesModifiers;
use Tests\TestCase;

/**
 * Regresi temuan code review fitur Topping / Pilihan Produk.
 */
class ModifierReviewFixesTest extends TestCase
{
    use CreatesModifiers;
    use RefreshDatabase;

    private string $storeId;

    private Product $geprek;

    private Product $teh;

    private ModifierGroup $spicy;

    private ModifierGroup $topping;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = Store::factory()->create()->id;
        $this->geprek = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Ayam Geprek',
            'price' => 22_000,
            'stock' => 50,
        ]);
        $this->teh = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Es Teh',
            'price' => 5_000,
            'stock' => 50,
        ]);
        $this->spicy = $this->modifierGroup($this->storeId, 'Level Pedas', 1, 1, [['Level 1', 0], ['Level 3', 0]]);
        $this->topping = $this->modifierGroup($this->storeId, 'Topping', 0, 3, [['Keju', 3_000], ['Telur', 4_000]]);
        $this->attachGroups($this->geprek, $this->spicy, $this->topping);
    }

    // ---------------------------------------------------------------- P1-1

    public function test_editing_open_bill_keeps_old_lines_when_option_becomes_unavailable(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $oldModifiers = [$this->pick($this->spicy, 'Level 3'), $this->pick($this->topping, 'Keju')];
        $billId = $this->createBill([[
            'product_id' => $this->geprek->id,
            'qty' => 1,
            'modifiers' => $oldModifiers,
        ]]);

        // Keju habis setelah bill dibuat.
        $this->option($this->topping, 'Keju')->update(['is_available' => false]);

        $this->putJson("/api/open-bills/{$billId}", [
            'customer_name' => 'Meja 1',
            'items' => [
                // Baris lama identik (qty berubah) + urutan opsi dibalik: tetap dianggap sama.
                ['product_id' => $this->geprek->id, 'qty' => 2, 'modifiers' => array_reverse($oldModifiers)],
                ['product_id' => $this->teh->id, 'qty' => 1],
            ],
        ])->assertOk()
            ->assertJsonPath('data.items.0.unit_price', 25_000)
            ->assertJsonPath('data.items.0.modifiers_total', 3_000)
            ->assertJsonPath('data.items.0.subtotal', 50_000)
            ->assertJsonPath('data.total', 55_000);

        // Baris BARU dengan opsi habis tetap ditolak ketat.
        $this->putJson("/api/open-bills/{$billId}", [
            'items' => [
                ['product_id' => $this->geprek->id, 'qty' => 2, 'modifiers' => $oldModifiers],
                ['product_id' => $this->geprek->id, 'qty' => 1, 'modifiers' => $oldModifiers],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors(['items.1.modifiers.1.option_id']);
    }

    public function test_editing_open_bill_keeps_snapshot_price_when_option_or_product_price_changes(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $telur = $this->pick($this->topping, 'Telur');
        $modifiers = [$this->pick($this->spicy, 'Level 1'), $telur];
        $billId = $this->createBill([['product_id' => $this->geprek->id, 'qty' => 1, 'modifiers' => $modifiers]]);

        $this->option($this->topping, 'Telur')->update(['price' => 6_000, 'name' => 'Telur Asin']);
        $this->geprek->update(['price' => 30_000]);

        $this->putJson("/api/open-bills/{$billId}", [
            'items' => [['product_id' => $this->geprek->id, 'qty' => 3, 'modifiers' => $modifiers]],
        ])->assertOk()
            ->assertJsonPath('data.items.0.base_unit_price', 22_000)
            ->assertJsonPath('data.items.0.modifiers_total', 4_000)
            ->assertJsonPath('data.items.0.modifiers.1.option_name', 'Telur')
            ->assertJsonPath('data.total', 78_000);

        // Pilihan diubah: baris dianggap baru, harga server terbaru dipakai.
        $this->putJson("/api/open-bills/{$billId}", [
            'items' => [['product_id' => $this->geprek->id, 'qty' => 1, 'modifiers' => [
                $this->pick($this->spicy, 'Level 3'),
                $telur,
            ]]],
        ])->assertOk()
            ->assertJsonPath('data.items.0.base_unit_price', 30_000)
            ->assertJsonPath('data.items.0.modifiers_total', 6_000)
            ->assertJsonPath('data.total', 36_000);
    }

    public function test_editing_open_bill_accepts_old_line_after_group_detached_from_product(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $modifiers = [$this->pick($this->spicy, 'Level 1'), $this->pick($this->topping, 'Keju')];
        $billId = $this->createBill([['product_id' => $this->geprek->id, 'qty' => 1, 'modifiers' => $modifiers]]);

        // Topping dilepas dari produk, lalu grup baru yang wajib ditempel.
        $size = $this->modifierGroup($this->storeId, 'Ukuran', 1, 1, [['Besar', 2_000]]);
        DB::table('product_modifier_groups')
            ->where('product_id', $this->geprek->id)
            ->where('modifier_group_id', $this->topping->id)
            ->delete();
        $this->attachGroups($this->teh, $size);
        DB::table('product_modifier_groups')->insert([
            'product_id' => $this->geprek->id,
            'modifier_group_id' => $size->id,
            'sort_order' => 3,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->putJson("/api/open-bills/{$billId}", [
            'items' => [['product_id' => $this->geprek->id, 'qty' => 2, 'modifiers' => $modifiers]],
        ])->assertOk()
            ->assertJsonPath('data.total', 50_000)
            ->assertJsonCount(2, 'data.items.0.modifiers');

        $this->postJson("/api/open-bills/{$billId}/complete", [
            'payments' => [['method' => 'cash', 'amount' => 50_000]],
        ])->assertCreated()
            ->assertJsonPath('data.items.0.modifiers.1.option_name', 'Keju');
    }

    // ---------------------------------------------------------------- P2-2

    public function test_old_offline_client_without_modifiers_key_keeps_snapshot(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $billId = (string) Str::uuid();
        $modifiers = [$this->pick($this->spicy, 'Level 3'), $this->pick($this->topping, 'Telur')];

        $this->postJson('/api/sync/push', ['open_bills' => [[
            'id' => $billId,
            'customer_name' => 'Meja 2',
            'items' => [['product_id' => $this->geprek->id, 'qty' => 1, 'modifiers' => $modifiers]],
        ]]])->assertOk()->assertJsonPath('data.open_bills.0.status', 'created');
        $this->assertEquals(26_000, (float) OpenBill::query()->findOrFail($billId)->total);

        // Klien lama (tanpa key modifiers) menambah qty + item lain.
        $this->postJson('/api/sync/push', ['open_bills' => [[
            'id' => $billId,
            'customer_name' => 'Meja 2',
            'items' => [
                ['product_id' => $this->geprek->id, 'qty' => 2],
                ['product_id' => $this->teh->id, 'qty' => 1],
            ],
        ]]])->assertOk();

        $bill = OpenBill::query()->with('items')->findOrFail($billId);
        $this->assertEquals(57_000, (float) $bill->total);
        $line = $bill->items->firstWhere('product_id', $this->geprek->id);
        $this->assertCount(2, $line->modifiers);
        $this->assertEquals(4_000, (float) $line->modifiers_total);

        // modifiers: [] eksplisit tetap berarti tanpa pilihan (offline diterima).
        $this->postJson('/api/sync/push', ['open_bills' => [[
            'id' => $billId,
            'customer_name' => 'Meja 2',
            'items' => [['product_id' => $this->geprek->id, 'qty' => 1, 'modifiers' => []]],
        ]]])->assertOk();

        $bill = OpenBill::query()->with('items')->findOrFail($billId);
        $this->assertEquals(22_000, (float) $bill->total);
        $this->assertNull($bill->items->first()->modifiers);
    }

    public function test_old_offline_client_paying_open_bill_keeps_snapshot_in_transaction(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $billId = $this->createBill([[
            'product_id' => $this->geprek->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->spicy, 'Level 1'), $this->pick($this->topping, 'Keju')],
        ]]);

        $this->postJson('/api/sync/push', ['transactions' => [[
            'id' => (string) Str::uuid(),
            'open_bill_id' => $billId,
            'items' => [['product_id' => $this->geprek->id, 'qty' => 1, 'unit_price' => 22_000]],
            'payments' => [['method' => 'cash', 'amount' => 25_000]],
        ]]])->assertOk()->assertJsonPath('data.transactions.0.status', 'created');

        $item = TransactionItem::query()->firstOrFail();
        $this->assertSame('25000.00', $item->unit_price);
        $this->assertCount(2, $item->modifiers);
    }

    // ---------------------------------------------------------------- P1-2, P2-1

    public function test_sync_group_product_ids_skips_deleted_products_but_rejects_foreign(): void
    {
        $this->authenticate($this->storeId);
        $groupId = (string) Str::uuid();
        $this->teh->delete();
        $foreign = Product::factory()->create(['store_id' => Store::factory()->create()->id]);

        $group = fn (array $productIds) => ['modifier_groups' => [[
            'id' => $groupId,
            'name' => 'Ukuran',
            'options' => [['id' => (string) Str::uuid(), 'name' => 'Besar', 'price' => 2_000]],
            'product_ids' => $productIds,
        ]]];

        $this->postJson('/api/sync/push', $group([$this->geprek->id, $this->teh->id]))
            ->assertOk()
            ->assertJsonPath('data.modifier_groups.0.status', 'created');

        $this->assertDatabaseHas('product_modifier_groups', ['product_id' => $this->geprek->id, 'modifier_group_id' => $groupId]);
        $this->assertDatabaseMissing('product_modifier_groups', ['product_id' => $this->teh->id, 'modifier_group_id' => $groupId]);

        $this->postJson('/api/sync/push', $group([$this->geprek->id, $foreign->id]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['modifier_groups.0.product_ids']);

        // REST tetap ketat untuk produk terhapus.
        $this->putJson("/api/modifier-groups/{$groupId}", ['product_ids' => [$this->geprek->id, $this->teh->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['product_ids']);
    }

    public function test_sync_product_ids_change_is_visible_in_incremental_pull(): void
    {
        $this->authenticate($this->storeId);
        $cursor = $this->getJson('/api/sync/pull')->assertOk()->json('meta.next_cursor');

        $this->travel(2)->seconds();

        // Payload grup identik selain product_ids (sudah ada di server).
        $this->postJson('/api/sync/push', ['modifier_groups' => [[
            'id' => $this->topping->id,
            'name' => 'Topping',
            'min_select' => 0,
            'max_select' => 3,
            'options' => $this->topping->options->map(fn (ModifierOption $option) => [
                'id' => $option->id,
                'name' => $option->name,
                'price' => (float) $option->price,
                'is_available' => true,
                'sort_order' => $option->sort_order,
            ])->all(),
            'product_ids' => [$this->geprek->id, $this->teh->id],
        ]]])->assertOk()->assertJsonPath('data.modifier_groups.0.status', 'updated');

        $response = $this->getJson('/api/sync/pull?since='.urlencode($cursor))->assertOk();
        $pulled = collect($response->json('data.modifier_groups'))->firstWhere('id', $this->topping->id);
        $this->assertNotNull($pulled);
        $this->assertEqualsCanonicalizing([$this->geprek->id, $this->teh->id], $pulled['product_ids']);
    }

    public function test_option_availability_toggle_resends_group_in_incremental_pull(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $cursor = $this->getJson('/api/sync/pull')->assertOk()->json('meta.next_cursor');

        $this->travel(2)->seconds();
        $keju = $this->option($this->topping, 'Keju');
        $this->patchJson("/api/modifier-options/{$keju->id}/availability", ['is_available' => false])->assertOk();

        $response = $this->getJson('/api/sync/pull?since='.urlencode($cursor))->assertOk();
        $ids = collect($response->json('data.modifier_groups'))->pluck('id')->all();
        $this->assertSame([$this->topping->id], $ids);
        $pulled = collect($response->json('data.modifier_groups'))->first();
        $this->assertFalse(collect($pulled['options'])->firstWhere('id', $keju->id)['is_available']);
    }

    // ---------------------------------------------------------------- P2-3

    public function test_product_store_is_atomic_when_group_attach_fails(): void
    {
        $this->authenticate($this->storeId);
        $groups = collect(range(1, ModifierGroup::MAX_GROUPS_PER_PRODUCT))
            ->map(fn (int $i) => $this->modifierGroup($this->storeId, "Grup {$i}", 0, 1, [['A', 0]])->id)
            ->all();

        $this->postJson('/api/products', [
            'name' => 'Kopi Baru',
            'price' => 10_000,
            'modifier_group_ids' => $groups,
        ])->assertCreated();

        // Update produk berulang dengan daftar grup sama/berbeda tidak 500.
        $productId = Product::query()->where('name', 'Kopi Baru')->value('id');
        $this->putJson("/api/products/{$productId}", ['modifier_group_ids' => array_reverse($groups)])->assertOk();
        $this->putJson("/api/products/{$productId}", ['modifier_group_ids' => array_reverse($groups)])->assertOk();
        $this->assertSame(
            array_reverse($groups),
            DB::table('product_modifier_groups')->where('product_id', $productId)->orderBy('sort_order')->pluck('modifier_group_id')->all(),
        );

    }

    public function test_product_store_rolls_back_when_group_attach_fails(): void
    {
        // Binding diganti sebelum request pertama (instance controller di-cache per route).
        $deleted = $this->modifierGroup($this->storeId, 'Akan Dihapus', 0, 1, [['A', 0]]);
        $service = app(ModifierGroupService::class);
        $this->app->instance(ModifierGroupService::class, new class($service, $deleted) extends ModifierGroupService
        {
            public function __construct(private ModifierGroupService $inner, private ModifierGroup $deleted)
            {
            }

            public function syncGroupsForProduct(Product $product, array $groupIds, string $field = 'modifier_group_ids'): bool
            {
                // Grup dihapus perangkat lain tepat setelah validasi awal lolos.
                $this->inner->delete($this->deleted);

                return $this->inner->syncGroupsForProduct($product, $groupIds, $field);
            }
        });
        $this->authenticate($this->storeId);

        $this->postJson('/api/products', [
            'name' => 'Produk Batal',
            'price' => 10_000,
            'stock' => 5,
            'modifier_group_ids' => [$deleted->id],
        ])->assertUnprocessable()->assertJsonValidationErrors(['modifier_group_ids']);

        $this->assertDatabaseMissing('products', ['name' => 'Produk Batal']);
        $this->assertDatabaseMissing('stock_movements', ['quantity' => 5]);
        // Hapus grup di dalam transaksi yang sama ikut dibatalkan.
        $this->assertNotSoftDeleted('modifier_groups', ['id' => $deleted->id]);
    }

    // ---------------------------------------------------------------- P2-4

    public function test_rest_rejects_min_select_above_option_count_but_sync_accepts(): void
    {
        $this->authenticate($this->storeId);

        $this->postJson('/api/modifier-groups', [
            'name' => 'Saus',
            'min_select' => 2,
            'max_select' => 3,
            'options' => [['name' => 'Sambal', 'price' => 0]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['min_select'])
            ->assertJsonPath('errors.min_select.0', 'Minimal pilihan (2) tidak boleh lebih dari jumlah opsi (1).');

        $this->putJson("/api/modifier-groups/{$this->spicy->id}", [
            'options' => [['id' => $this->option($this->spicy, 'Level 1')->id, 'name' => 'Level 1']],
            'min_select' => 1,
        ])->assertOk();

        $this->putJson("/api/modifier-groups/{$this->spicy->id}", ['options' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['min_select']);

        // Sinkron offline: diterima agar antrean tidak macet.
        $this->postJson('/api/sync/push', ['modifier_groups' => [[
            'id' => (string) Str::uuid(),
            'name' => 'Saus',
            'min_select' => 2,
            'max_select' => 3,
            'options' => [['id' => (string) Str::uuid(), 'name' => 'Sambal', 'price' => 0]],
        ]]])->assertOk()->assertJsonPath('data.modifier_groups.0.status', 'created');
    }

    public function test_strict_checkout_reports_required_group_unavailable(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        foreach ($this->spicy->options as $option) {
            $option->update(['is_available' => false]);
        }

        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->geprek->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 22_000]],
        ])->assertUnprocessable()
            ->assertJsonPath('errors', fn (array $errors) => str_contains(
                $errors['items.0.modifiers'][0] ?? '',
                'sedang tidak tersedia',
            ));
    }

    // ---------------------------------------------------------------- P2-5

    public function test_order_conversion_checks_stock_over_total_qty_per_product(): void
    {
        $this->geprek->update(['stock' => 3]);
        $order = Order::query()->create([
            'store_id' => $this->storeId,
            'order_number' => 'ORD-'.strtoupper(Str::random(8)),
            'status' => 'new',
            'source' => 'catalog',
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'subtotal' => 88_000,
            'total' => 88_000,
            'item_count' => 4,
            'placed_at' => now(),
        ]);
        foreach ([2, 2] as $qty) {
            $order->items()->create([
                'product_id' => $this->geprek->id,
                'name' => 'Ayam Geprek',
                'sku' => 'GPR',
                'unit' => 'pcs',
                'price' => 22_000,
                'quantity' => $qty,
                'subtotal' => 22_000 * $qty,
            ]);
        }

        try {
            app(OrderConversionService::class)->convert($order);
            $this->fail('Konversi seharusnya ditolak.');
        } catch (ValidationException $exception) {
            $this->assertSame('Stok Ayam Geprek tidak mencukupi.', $exception->errors()['items'][0]);
        }

        $this->assertEquals(3, (float) $this->geprek->fresh()->stock);
        $this->assertNull($order->fresh()->transaction_id);
    }

    // ---------------------------------------------------------------- P3

    public function test_client_cannot_switch_to_offline_modifier_mode(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $this->option($this->topping, 'Keju')->update(['is_available' => false]);
        $items = [[
            'product_id' => $this->geprek->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->spicy, 'Level 1'), $this->pick($this->topping, 'Keju')],
        ]];

        $this->postJson('/api/transactions', [
            'modifier_mode' => 'offline',
            'items' => $items,
            'payments' => [['method' => 'cash', 'amount' => 25_000]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['items.0.modifiers.1.option_id']);

        $this->postJson('/api/open-bills', [
            'modifier_mode' => 'offline',
            'customer_name' => 'Meja 9',
            'items' => $items,
        ])->assertUnprocessable()->assertJsonValidationErrors(['items.0.modifiers.1.option_id']);
    }

    public function test_strict_resolver_ignores_pivot_pointing_to_other_store_group(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $foreign = $this->modifierGroup(Store::factory()->create()->id, 'Asing', 0, 1, [['Gratis', 0]]);
        DB::table('product_modifier_groups')->insert([
            'product_id' => $this->teh->id,
            'modifier_group_id' => $foreign->id,
            'sort_order' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->postJson('/api/transactions', [
            'items' => [['product_id' => $this->teh->id, 'qty' => 1, 'modifiers' => [$this->pick($foreign, 'Gratis')]]],
            'payments' => [['method' => 'cash', 'amount' => 5_000]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['items.0.modifiers']);
    }

    public function test_restored_group_recomputes_normalized_name_and_rejects_duplicates(): void
    {
        $this->authenticate($this->storeId);
        $service = app(ModifierGroupService::class);
        $service->delete($this->topping);
        $this->assertNull(ModifierGroup::withTrashed()->findOrFail($this->topping->id)->normalized_name);

        // Restore lewat sinkron tanpa mengubah nama: normalized_name terisi lagi.
        $service->save($this->storeId, ModifierGroup::withTrashed()->findOrFail($this->topping->id), ['min_select' => 0]);
        $this->assertSame('topping', ModifierGroup::query()->findOrFail($this->topping->id)->normalized_name);

        // Nama yang sama (beda huruf) ditolak 422, bukan 500.
        $this->postJson('/api/modifier-groups', ['name' => 'TOPPING', 'options' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        // Grup terhapus lain yang dipulihkan dengan nama bentrok juga ditolak.
        $other = $this->modifierGroup($this->storeId, 'Saus', 0, 1, [['Sambal', 0]]);
        $service->delete($other);
        $other = ModifierGroup::withTrashed()->findOrFail($other->id);
        $other->forceFill(['name' => 'Topping', 'normalized_name' => null])->saveQuietly();

        $this->expectException(ValidationException::class);
        $service->save($this->storeId, $other, []);
    }

    public function test_unique_constraint_race_on_group_name_maps_to_422(): void
    {
        $this->authenticate($this->storeId);
        // Simulasikan balapan: pemeriksaan nama lolos, indeks unik yang menolak.
        $service = new class extends ModifierGroupService
        {
            public function nameTaken(string $storeId, string $name, ?string $ignoreId = null): bool
            {
                return false;
            }
        };

        try {
            $service->save($this->storeId, null, ['name' => 'topping']);
            $this->fail('Seharusnya ditolak.');
        } catch (ValidationException $exception) {
            $this->assertSame('Nama grup pilihan sudah digunakan.', $exception->errors()['name'][0]);
        }
    }

    public function test_group_product_ids_respect_max_groups_per_product(): void
    {
        $this->authenticate($this->storeId);
        for ($i = 1; $i <= ModifierGroup::MAX_GROUPS_PER_PRODUCT - 2; $i++) {
            $this->attachGroupAt($this->geprek, $this->modifierGroup($this->storeId, "Grup {$i}", 0, 1, [['A', 0]]), $i + 2);
        }
        $extra = $this->modifierGroup($this->storeId, 'Ekstra', 0, 1, [['A', 0]]);

        $this->putJson("/api/modifier-groups/{$extra->id}", ['product_ids' => [$this->teh->id, $this->geprek->id]])
            ->assertUnprocessable()
            ->assertJsonPath('errors.product_ids.0', 'Satu produk maksimal memiliki 20 grup pilihan.');
        $this->assertDatabaseMissing('product_modifier_groups', ['modifier_group_id' => $extra->id]);

        // Produk lain tetap bisa; urutan ditaruh terakhir.
        $this->putJson("/api/modifier-groups/{$extra->id}", ['product_ids' => [$this->teh->id]])->assertOk();
        $this->attachGroupAt($this->teh, $this->modifierGroup($this->storeId, 'Lain', 0, 1, [['A', 0]]), 5);
        $another = $this->modifierGroup($this->storeId, 'Baru', 0, 1, [['A', 0]]);
        $this->putJson("/api/modifier-groups/{$another->id}", ['product_ids' => [$this->teh->id]])->assertOk();
        $this->assertSame(6, (int) DB::table('product_modifier_groups')
            ->where('product_id', $this->teh->id)
            ->where('modifier_group_id', $another->id)
            ->value('sort_order'));
    }

    public function test_fractional_qty_with_modifiers_rounds_like_frontend(): void
    {
        $this->authenticate($this->storeId, User::ROLE_CASHIER);
        $kg = Unit::query()->where('store_id', $this->storeId)->where('abbreviation', 'kg')->first()
            ?? Unit::create([
                'id' => (string) Str::uuid(),
                'store_id' => $this->storeId,
                'name' => 'kg',
                'abbreviation' => 'kg',
                'is_default' => false,
            ]);
        $beef = Product::factory()->create([
            'store_id' => $this->storeId,
            'unit_id' => $kg->id,
            'name' => 'Daging Sapi',
            'price' => 32_000,
            'stock' => 10,
        ]);
        $cut = $this->modifierGroup($this->storeId, 'Potong', 0, 1, [['Giling', 2_500]]);
        $this->attachGroups($beef, $cut);

        foreach ([[0.5, 17_250], [0.333, 11_489]] as [$qty, $expected]) {
            $this->postJson('/api/transactions', [
                'items' => [['product_id' => $beef->id, 'qty' => $qty, 'unit_name' => 'kg', 'modifiers' => [$this->pick($cut, 'Giling')]]],
                'payments' => [['method' => 'cash', 'amount' => $expected]],
            ])->assertCreated()
                ->assertJsonPath('data.items.0.unit_price', 34_500)
                ->assertJsonPath('data.items.0.subtotal', $expected)
                ->assertJsonPath('data.total', $expected);
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function createBill(array $items): string
    {
        return $this->postJson('/api/open-bills', [
            'customer_name' => 'Meja 1',
            'items' => $items,
        ])->assertCreated()->json('data.id');
    }

    private function attachGroupAt(Product $product, ModifierGroup $group, int $sortOrder): void
    {
        DB::table('product_modifier_groups')->insert([
            'product_id' => $product->id,
            'modifier_group_id' => $group->id,
            'sort_order' => $sortOrder,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RbacEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create([
            'catalog_slug' => 'toko-rbac',
            'catalog_active' => true,
        ]);
        $this->storeId = $this->store->id;
    }

    private function actAs(string $role, string $name = 'Pengguna'): User
    {
        $this->app['auth']->forgetGuards();

        return $this->authenticate($this->storeId, $role, $name);
    }

    private function product(array $overrides = []): Product
    {
        return Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 50,
            ...$overrides,
        ]);
    }

    private function checkoutPayload(Product $product, array $overrides = []): array
    {
        return [
            'store_id' => $this->storeId,
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000]],
            ...$overrides,
        ];
    }

    public function test_cashier_can_read_products_and_transact_but_not_manage_catalog_or_reports(): void
    {
        $product = $this->product();
        $this->actAs(User::ROLE_CASHIER);

        $this->getJson('/api/products?store_id='.$this->storeId)->assertOk();
        $this->getJson('/api/products/'.$product->id.'?store_id='.$this->storeId)->assertOk();
        $this->getJson('/api/orders?store_id='.$this->storeId)->assertOk();
        $this->getJson('/api/open-bills?store_id='.$this->storeId)->assertOk();
        $this->getJson('/api/transactions?store_id='.$this->storeId)->assertOk();
        $this->postJson('/api/transactions', $this->checkoutPayload($product))->assertCreated();

        $this->postJson('/api/products', [
            'store_id' => $this->storeId,
            'name' => 'Produk Baru',
            'price' => 5_000,
        ])->assertForbidden();

        $this->putJson('/api/products/'.$product->id, [
            'store_id' => $this->storeId,
            'name' => 'Diubah',
        ])->assertForbidden();

        $this->deleteJson('/api/products/'.$product->id, ['store_id' => $this->storeId])
            ->assertForbidden();

        $this->postJson('/api/products/'.$product->id.'/stock-movements', [
            'store_id' => $this->storeId,
            'type' => 'restock',
            'quantity' => 1,
        ])->assertForbidden();

        $this->postJson('/api/suppliers', [
            'store_id' => $this->storeId,
            'name' => 'Supplier Baru',
        ])->assertForbidden();

        $this->postJson('/api/units', [
            'name' => 'Kilogram Baru',
            'abbreviation' => 'kgb',
        ])->assertForbidden();

        $this->getJson('/api/reports/summary?store_id='.$this->storeId.'&from=2026-10-17&to=2026-10-18')
            ->assertForbidden();
        $this->getJson('/api/users')->assertForbidden();
        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->storeId,
            'is_active' => false,
        ])->assertForbidden();
    }

    public function test_warehouse_can_manage_products_and_stock_but_not_transactions_or_reports(): void
    {
        $product = $this->product();
        $this->actAs(User::ROLE_WAREHOUSE);

        $this->postJson('/api/products', [
            'store_id' => $this->storeId,
            'name' => 'Produk Gudang',
            'price' => 7_000,
            'stock' => 3,
        ])->assertCreated();

        $this->getJson('/api/products?store_id='.$this->storeId)->assertOk();

        $this->postJson('/api/products/'.$product->id.'/stock-movements', [
            'store_id' => $this->storeId,
            'type' => 'restock',
            'quantity' => 2,
        ])->assertCreated();

        $this->postJson('/api/suppliers', [
            'store_id' => $this->storeId,
            'name' => 'Supplier Gudang',
        ])->assertCreated();

        $this->postJson('/api/units', [
            'name' => 'Satuan Gudang',
            'abbreviation' => 'sgd',
        ])->assertCreated();

        $this->postJson('/api/transactions', $this->checkoutPayload($product))->assertForbidden();
        $this->getJson('/api/transactions?store_id='.$this->storeId)->assertForbidden();
        $this->getJson('/api/open-bills?store_id='.$this->storeId)->assertForbidden();
        $this->getJson('/api/orders?store_id='.$this->storeId)->assertForbidden();
        $this->getJson('/api/reports/summary?store_id='.$this->storeId.'&from=2026-10-17&to=2026-10-18')
            ->assertForbidden();
        $this->getJson('/api/users')->assertForbidden();
    }

    public function test_admin_has_full_operations_but_not_users_or_catalog_settings(): void
    {
        $product = $this->product();
        $this->actAs(User::ROLE_ADMIN);

        $this->postJson('/api/products', [
            'store_id' => $this->storeId,
            'name' => 'Produk Admin',
            'price' => 9_000,
        ])->assertCreated();

        $this->postJson('/api/transactions', $this->checkoutPayload($product))->assertCreated();
        $this->getJson('/api/transactions?store_id='.$this->storeId)->assertOk();
        $this->getJson('/api/reports/summary?store_id='.$this->storeId.'&from=2026-10-17&to=2026-10-18')
            ->assertOk();
        $this->getJson('/api/orders?store_id='.$this->storeId)->assertOk();

        $this->getJson('/api/users')->assertForbidden();
        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->storeId,
            'is_active' => false,
        ])->assertForbidden();
    }

    public function test_owner_can_manage_catalog_settings(): void
    {
        $this->actAs(User::ROLE_OWNER);

        $this->patchJson('/api/catalog/settings', [
            'store_id' => $this->storeId,
            'is_active' => false,
        ])->assertOk()
            ->assertJsonPath('data.is_active', false);
    }

    public function test_cross_store_access_is_blocked_for_every_role(): void
    {
        $otherStore = Store::factory()->create();
        $otherProduct = Product::factory()->create([
            'store_id' => $otherStore->id,
            'name' => 'Produk Toko Lain',
        ]);
        $this->product(['name' => 'Produk Sendiri']);

        foreach ([User::ROLE_OWNER, User::ROLE_ADMIN, User::ROLE_CASHIER, User::ROLE_WAREHOUSE] as $role) {
            $this->actAs($role);

            // store_id milik toko lain ditolak 403.
            $this->getJson('/api/products?store_id='.$otherStore->id)->assertForbidden();
            $this->postJson('/api/transactions', $this->checkoutPayload($otherProduct, [
                'store_id' => $otherStore->id,
            ]))->assertForbidden();
            $this->getJson('/api/sync/pull?store_id='.$otherStore->id)->assertForbidden();

            // Resource toko lain tidak bocor walau store_id sendiri.
            $this->getJson('/api/products/'.$otherProduct->id.'?store_id='.$this->storeId)
                ->assertNotFound();
            $this->getJson('/api/products?store_id='.$this->storeId)
                ->assertOk()
                ->assertJsonMissing(['id' => $otherProduct->id]);
        }
    }

    public function test_cross_store_units_are_blocked_for_every_role(): void
    {
        $otherStore = Store::factory()->create();
        $otherUnit = Unit::query()
            ->where('store_id', $otherStore->id)
            ->where('abbreviation', 'pcs')
            ->firstOrFail();
        $ownUnit = Unit::query()
            ->where('store_id', $this->storeId)
            ->where('abbreviation', 'pcs')
            ->firstOrFail();

        foreach ([User::ROLE_OWNER, User::ROLE_ADMIN, User::ROLE_CASHIER, User::ROLE_WAREHOUSE] as $role) {
            $this->actAs($role);

            $this->getJson('/api/units/'.$otherUnit->id.'?store_id='.$this->storeId)
                ->assertNotFound();
            $this->getJson('/api/units?store_id='.$this->storeId)
                ->assertOk()
                ->assertJsonMissing(['id' => $otherUnit->id])
                ->assertJsonFragment(['id' => $ownUnit->id]);

            if ($role === User::ROLE_CASHIER) {
                continue;
            }

            $this->putJson('/api/units/'.$otherUnit->id, [
                'store_id' => $this->storeId,
                'name' => 'Bajak Toko Lain',
                'abbreviation' => 'bajak',
            ])->assertNotFound();

            $this->deleteJson('/api/units/'.$otherUnit->id, [
                'store_id' => $this->storeId,
            ])->assertNotFound();

            $this->postJson('/api/products', [
                'store_id' => $this->storeId,
                'name' => 'Produk Satuan Toko Lain',
                'price' => 5_000,
                'unit_id' => $otherUnit->id,
            ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['unit_id']);
        }

        $this->assertDatabaseHas('units', [
            'id' => $otherUnit->id,
            'store_id' => $otherStore->id,
            'name' => 'Pieces',
            'abbreviation' => 'pcs',
        ]);
    }

    public function test_sync_rejects_cross_store_unit_references_and_hides_other_store_units(): void
    {
        $otherStore = Store::factory()->create();
        $otherUnit = Unit::query()
            ->where('store_id', $otherStore->id)
            ->where('abbreviation', 'pcs')
            ->firstOrFail();
        $this->actAs(User::ROLE_OWNER);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'units' => [[
                'id' => $otherUnit->id,
                'name' => 'Bajak',
                'abbreviation' => 'bjk',
            ]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['units.0.id']);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'products' => [[
                'id' => (string) Str::uuid(),
                'name' => 'Produk Satuan Luar',
                'price' => 5_000,
                'unit_id' => $otherUnit->id,
            ]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['products.0.unit_id']);

        $this->getJson('/api/sync/pull?store_id='.$this->storeId)
            ->assertOk()
            ->assertJsonMissing(['id' => $otherUnit->id]);
    }

    public function test_transaction_uses_token_user_not_client_supplied_identity(): void
    {
        $product = $this->product();
        $cashier = $this->actAs(User::ROLE_CASHIER, 'Dewi');
        $other = User::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Orang Lain',
        ]);

        $response = $this->postJson('/api/transactions', $this->checkoutPayload($product, [
            'user_id' => $other->id,
            'cashier_name' => 'Nama Palsu',
        ]));

        $response->assertCreated()->assertJsonPath('data.cashier_name', 'Dewi');

        $transaction = Transaction::query()->firstOrFail();
        $this->assertSame($cashier->id, $transaction->user_id);
        $this->assertSame('Dewi', $transaction->cashier_name);
    }

    public function test_sync_push_enforces_permissions_per_data_type(): void
    {
        $product = $this->product();

        $this->actAs(User::ROLE_CASHIER, 'Dewi');

        $transactionPayload = [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'user_id' => 999,
                'cashier_name' => 'Dewi',
                'items' => [['product_id' => $product->id, 'qty' => 1]],
                'payments' => [['method' => 'cash', 'amount' => 18_000]],
            ]],
        ];

        $this->postJson('/api/sync/push', $transactionPayload)->assertOk();

        $transaction = Transaction::query()->firstOrFail();
        $this->assertSame('Dewi', $transaction->cashier_name);
        $this->assertSame(
            User::query()->where('name', 'Dewi')->where('store_id', $this->storeId)->value('id'),
            $transaction->user_id,
        );

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'products' => [[
                'id' => (string) Str::uuid(),
                'name' => 'Produk Kasir',
                'price' => 1_000,
            ]],
        ])->assertForbidden();

        $this->actAs(User::ROLE_WAREHOUSE);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => $transactionPayload['transactions'],
        ])->assertForbidden();

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'units' => [[
                'id' => (string) Str::uuid(),
                'name' => 'Gram',
                'abbreviation' => 'gr',
            ]],
        ])->assertOk();
    }

    public function test_sync_keeps_queued_cashier_name_only_when_user_is_in_same_store(): void
    {
        $product = $this->product();
        $cashier = $this->actAs(User::ROLE_CASHIER, 'Dewi');
        $sameStoreCashier = User::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Rina',
            'role' => User::ROLE_CASHIER,
        ]);
        User::factory()->create([
            'store_id' => Store::factory()->create()->id,
            'name' => 'Budi',
            'role' => User::ROLE_CASHIER,
        ]);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'cashier_name' => 'Rina',
                'items' => [['product_id' => $product->id, 'qty' => 1]],
                'payments' => [['method' => 'cash', 'amount' => 18_000]],
            ]],
        ])->assertOk();

        $first = Transaction::query()->latest('created_at')->firstOrFail();
        $this->assertSame('Rina', $first->cashier_name, 'Nama kasir satu toko dipertahankan.');
        $this->assertSame($cashier->id, $first->user_id);

        $this->postJson('/api/sync/push', [
            'store_id' => $this->storeId,
            'transactions' => [[
                'id' => (string) Str::uuid(),
                'cashier_name' => 'Budi',
                'items' => [['product_id' => $product->id, 'qty' => 1]],
                'payments' => [['method' => 'cash', 'amount' => 18_000]],
            ]],
        ])->assertOk();

        $second = Transaction::query()->whereKeyNot($first->id)->firstOrFail();
        $this->assertSame('Dewi', $second->cashier_name, 'Nama dari toko lain jatuh ke pengguna token.');
        $this->assertSame($cashier->id, $second->user_id);
        $this->assertNotSame($sameStoreCashier->id, $second->user_id);
    }

    public function test_sync_pull_filters_data_types_by_role(): void
    {
        $this->product();
        Transaction::factory()->create(['store_id' => $this->storeId]);

        $this->actAs(User::ROLE_CASHIER);
        $this->getJson('/api/sync/pull?store_id='.$this->storeId)
            ->assertOk()
            ->assertJsonCount(1, 'data.transactions')
            ->assertJsonCount(0, 'data.suppliers')
            ->assertJsonCount(0, 'data.stock_movements')
            ->assertJsonCount(1, 'data.products');

        $this->actAs(User::ROLE_WAREHOUSE);
        $this->getJson('/api/sync/pull?store_id='.$this->storeId)
            ->assertOk()
            ->assertJsonCount(0, 'data.transactions')
            ->assertJsonCount(0, 'data.open_bills')
            ->assertJsonCount(1, 'data.products');

        $this->actAs(User::ROLE_ADMIN);
        $this->getJson('/api/sync/pull?store_id='.$this->storeId)
            ->assertOk()
            ->assertJsonCount(1, 'data.transactions')
            ->assertJsonCount(1, 'data.products');
    }
}

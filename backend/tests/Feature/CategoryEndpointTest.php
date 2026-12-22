<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

class CategoryEndpointTest extends TestCase
{
    use RefreshDatabase;

    private function category(string $storeId, string $name, int $sortOrder = 1): Category
    {
        return Category::create(['store_id' => $storeId, 'name' => $name, 'sort_order' => $sortOrder]);
    }

    public function test_owner_can_create_list_rename_and_reorder_categories(): void
    {
        $storeId = $this->authenticate()->store_id;

        $this->postJson('/api/categories', ['name' => '  Minuman '])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Minuman')
            ->assertJsonPath('data.sort_order', 1)
            ->assertJsonPath('data.products_count', 0);
        $snack = $this->postJson('/api/categories', ['name' => 'Snack'])
            ->assertCreated()
            ->assertJsonPath('data.sort_order', 2)
            ->json('data.id');

        $this->getJson('/api/categories')
            ->assertOk()
            ->assertJsonPath('meta.count', 2)
            ->assertJsonPath('data.0.name', 'Minuman')
            ->assertJsonPath('data.1.name', 'Snack');

        $this->patchJson("/api/categories/{$snack}", ['name' => 'Camilan'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Camilan');

        $this->postJson("/api/categories/{$snack}/move", ['direction' => 'up'])
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Camilan')
            ->assertJsonPath('data.0.sort_order', 1)
            ->assertJsonPath('data.1.name', 'Minuman')
            ->assertJsonPath('data.1.sort_order', 2);

        // Sudah paling atas: tetap di tempat.
        $this->postJson("/api/categories/{$snack}/move", ['direction' => 'up'])
            ->assertOk()
            ->assertJsonPath('data.0.id', $snack);

        $this->postJson("/api/categories/{$snack}/move", ['direction' => 'down'])
            ->assertOk()
            ->assertJsonPath('data.1.id', $snack);

        $this->postJson("/api/categories/{$snack}/move", ['direction' => 'samping'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['direction']);

        $this->assertDatabaseHas('categories', [
            'id' => $snack,
            'store_id' => $storeId,
            'normalized_name' => 'camilan',
        ]);
    }

    public function test_cashier_can_read_but_not_manage_categories(): void
    {
        $storeId = Store::factory()->create()->id;
        $category = $this->category($storeId, 'Minuman');
        $this->authenticate($storeId, User::ROLE_CASHIER);

        $this->getJson('/api/categories')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson("/api/categories/{$category->id}")->assertOk();

        $this->postJson('/api/categories', ['name' => 'Rokok'])->assertForbidden();
        $this->patchJson("/api/categories/{$category->id}", ['name' => 'Es'])->assertForbidden();
        $this->postJson("/api/categories/{$category->id}/move", ['direction' => 'down'])->assertForbidden();
        $this->deleteJson("/api/categories/{$category->id}")->assertForbidden();

        $this->postJson('/api/sync/push', [
            'categories' => [['id' => (string) Str::uuid(), 'name' => 'Rokok']],
        ])->assertForbidden();
        $this->postJson('/api/sync/push', ['deleted_categories' => [$category->id]])->assertForbidden();

        $this->assertDatabaseCount('categories', 1);
        $this->assertSame('Minuman', $category->fresh()->name);
    }

    public function test_warehouse_and_admin_can_manage_categories(): void
    {
        $storeId = Store::factory()->create()->id;

        foreach ([User::ROLE_WAREHOUSE, User::ROLE_ADMIN] as $index => $role) {
            $this->authenticate($storeId, $role, "Peran {$index}");

            $id = $this->postJson('/api/categories', ['name' => "Rokok {$role}"])
                ->assertCreated()
                ->json('data.id');
            $this->patchJson("/api/categories/{$id}", ['name' => "Kretek {$role}"])->assertOk();
            $this->deleteJson("/api/categories/{$id}")->assertOk();
        }

        $this->assertDatabaseCount('categories', 0);
    }

    public function test_other_store_categories_are_not_found_and_not_listed(): void
    {
        $foreign = $this->category(Store::factory()->create()->id, 'Rahasia');
        $this->authenticate();

        $this->getJson('/api/categories')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/categories/{$foreign->id}")->assertNotFound();
        $this->patchJson("/api/categories/{$foreign->id}", ['name' => 'Ambil'])->assertNotFound();
        $this->postJson("/api/categories/{$foreign->id}/move", ['direction' => 'up'])->assertNotFound();
        $this->deleteJson("/api/categories/{$foreign->id}")->assertNotFound();

        $this->assertSame('Rahasia', $foreign->fresh()->name);
    }

    public function test_names_are_unique_per_store_regardless_of_case(): void
    {
        $storeId = $this->authenticate()->store_id;
        $minuman = $this->category($storeId, 'Minuman');
        $snack = $this->category($storeId, 'Snack', 2);

        $this->postJson('/api/categories', ['name' => ' MINUMAN '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name'])
            ->assertJsonPath('errors.name.0', 'Nama kategori sudah digunakan.');
        $this->patchJson("/api/categories/{$snack->id}", ['name' => 'minuman'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
        $this->postJson('/api/categories', ['name' => str_repeat('a', 41)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
        $this->postJson('/api/categories', ['name' => '   '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        // Mengubah huruf besar/kecil nama sendiri tetap boleh.
        $this->patchJson("/api/categories/{$minuman->id}", ['name' => 'MINUMAN'])
            ->assertOk()
            ->assertJsonPath('data.name', 'MINUMAN');

        $this->postJson('/api/sync/push', [
            'categories' => [['id' => (string) Str::uuid(), 'name' => 'snack']],
        ])->assertUnprocessable()->assertJsonValidationErrors(['categories.0.name']);

        // Nama yang sama di toko lain tidak bentrok.
        $this->category(Store::factory()->create()->id, 'Rokok');
        $this->postJson('/api/categories', ['name' => 'Rokok'])->assertCreated();
    }

    public function test_deleting_a_category_leaves_its_products_without_category(): void
    {
        $storeId = $this->authenticate()->store_id;
        $minuman = $this->category($storeId, 'Minuman');
        $snack = $this->category($storeId, 'Snack', 2);
        $products = Product::factory()->count(2)->create(['store_id' => $storeId, 'category_id' => $minuman->id]);
        $other = Product::factory()->create(['store_id' => $storeId, 'category_id' => $snack->id]);

        $this->getJson('/api/categories')->assertJsonPath('data.0.products_count', 2);

        $this->deleteJson("/api/categories/{$minuman->id}")
            ->assertOk()
            ->assertJsonPath('data.products_uncategorized', 2);

        $this->assertDatabaseMissing('categories', ['id' => $minuman->id]);
        foreach ($products as $product) {
            $this->assertNull($product->fresh()->category_id);
            $this->assertNotNull(Product::find($product->id), 'Produk tidak boleh ikut terhapus.');
        }
        $this->assertSame($snack->id, $other->fresh()->category_id);

        // Lewat sinkron: hasilnya sama, dan hapus ulang aman.
        $this->postJson('/api/sync/push', ['deleted_categories' => [$snack->id]])
            ->assertOk()
            ->assertJsonPath('data.deleted_categories.0.status', 'deleted');
        $this->assertNull($other->fresh()->category_id);
        $this->postJson('/api/sync/push', ['deleted_categories' => [$snack->id]])
            ->assertOk()
            ->assertJsonPath('data.deleted_categories.0.status', 'missing');
    }

    public function test_products_accept_only_categories_of_their_own_store(): void
    {
        $storeId = $this->authenticate()->store_id;
        $own = $this->category($storeId, 'Minuman');
        $foreign = $this->category(Store::factory()->create()->id, 'Asing');

        $this->postJson('/api/products', ['name' => 'Teh', 'price' => 5000, 'category_id' => $foreign->id])
            ->assertUnprocessable()
            ->assertJsonPath('errors.category_id.0', 'Kategori tidak ditemukan pada toko ini.');
        $this->postJson('/api/products', ['name' => 'Teh', 'price' => 5000, 'category_id' => (string) Str::uuid()])
            ->assertUnprocessable()
            ->assertJsonPath('errors.category_id.0', 'Kategori tidak ditemukan pada toko ini.');

        $productId = $this->postJson('/api/products', ['name' => 'Teh', 'price' => 5000, 'category_id' => $own->id])
            ->assertCreated()
            ->assertJsonPath('data.category_id', $own->id)
            ->assertJsonPath('data.category_name', 'Minuman')
            ->json('data.id');

        $this->patchJson("/api/products/{$productId}", ['category_id' => $foreign->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category_id']);
        $this->patchJson("/api/products/{$productId}", ['category_id' => null])
            ->assertOk()
            ->assertJsonPath('data.category_id', null);

        $syncId = (string) Str::uuid();
        $this->postJson('/api/sync/push', [
            'products' => [['id' => $syncId, 'name' => 'Kopi', 'price' => 8000, 'category_id' => $foreign->id]],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['products.0.category_id' => ['Kategori tidak ditemukan pada toko ini.']]);
        $this->assertDatabaseMissing('products', ['id' => $syncId]);

        $this->postJson('/api/sync/push', [
            'products' => [['id' => $syncId, 'name' => 'Kopi', 'price' => 8000, 'category_id' => $own->id]],
        ])->assertOk();
        $this->assertSame($own->id, Product::find($syncId)->category_id);
        $this->assertSame(0, Product::where('category_id', $foreign->id)->count());
    }

    public function test_legacy_text_category_from_old_clients_maps_to_a_store_category(): void
    {
        $storeId = $this->authenticate()->store_id;
        $minuman = $this->category($storeId, 'Minuman');

        $id = (string) Str::uuid();
        $this->postJson('/api/sync/push', [
            'products' => [
                ['id' => $id, 'name' => 'Es Teh', 'price' => 5000, 'category' => 'minuman'],
                ['id' => (string) Str::uuid(), 'name' => 'Rokok Kretek', 'price' => 30000, 'category' => 'Rokok'],
            ],
        ])->assertOk();

        $this->assertSame($minuman->id, Product::find($id)->category_id);
        $this->assertNull(Product::find($id)->category);
        $rokok = Category::where('store_id', $storeId)->where('normalized_name', 'rokok')->firstOrFail();
        $this->assertSame(2, $rokok->sort_order);
        $this->assertDatabaseCount('categories', 2);

        // Tab lama yang mengirim id kategori sebagai teks: dipetakan ke kategori itu,
        // dan UUID asing tidak pernah menjadi nama kategori baru.
        $foreign = $this->category(Store::factory()->create()->id, 'Asing');
        $this->postJson('/api/sync/push', [
            'products' => [
                ['id' => $id, 'name' => 'Es Teh', 'price' => 5000, 'category' => $rokok->id],
                ['id' => (string) Str::uuid(), 'name' => 'Teh Botol', 'price' => 5000, 'category' => $foreign->id],
                ['id' => (string) Str::uuid(), 'name' => 'Teh Gelas', 'price' => 3000, 'category' => (string) Str::uuid()],
            ],
        ])->assertOk();
        $this->assertSame($rokok->id, Product::find($id)->category_id);
        $this->assertSame(0, Product::where('category_id', $foreign->id)->count());
        $this->assertSame(2, Category::where('store_id', $storeId)->count());
    }

    public function test_sync_push_upserts_categories_and_pull_returns_them_per_store(): void
    {
        $storeId = Store::factory()->create()->id;
        $this->category(Store::factory()->create()->id, 'Toko Lain');
        $this->authenticate($storeId, User::ROLE_WAREHOUSE);

        $id = (string) Str::uuid();
        $this->postJson('/api/sync/push', [
            'categories' => [['id' => $id, 'name' => 'Sembako', 'sort_order' => 3]],
        ])->assertOk()->assertJsonPath('data.categories.0.status', 'created');
        $this->postJson('/api/sync/push', [
            'categories' => [['id' => $id, 'name' => 'Sembako Harian', 'sort_order' => 1]],
        ])->assertOk()->assertJsonPath('data.categories.0.status', 'updated');
        $this->postJson('/api/sync/push', [
            'categories' => [['id' => $id, 'name' => 'Sembako Harian', 'sort_order' => 1]],
        ])->assertOk()->assertJsonPath('data.categories.0.status', 'existing');

        $productId = (string) Str::uuid();
        $this->postJson('/api/sync/push', [
            'products' => [['id' => $productId, 'name' => 'Beras', 'price' => 70000, 'category_id' => $id]],
        ])->assertOk();

        $pull = $this->getJson('/api/sync/pull')->assertOk();
        $this->assertSame([['id' => $id, 'name' => 'Sembako Harian', 'sort_order' => 1]], collect($pull->json('data.categories'))
            ->map(fn ($row) => ['id' => $row['id'], 'name' => $row['name'], 'sort_order' => $row['sort_order']])
            ->all());
        $product = collect($pull->json('data.products'))->firstWhere('id', $productId);
        $this->assertSame($id, $product['category_id']);
        $this->assertSame('Sembako Harian', $product['category_name']);
        $this->assertSame(1, $pull->json('meta.counts.categories'));

        // Kasir menarik kategori juga (untuk tab Kasir).
        $this->authenticate($storeId, User::ROLE_CASHIER, 'Kasir');
        $this->getJson('/api/sync/pull')->assertOk()->assertJsonCount(1, 'data.categories');
    }

    public function test_sync_push_rejects_category_id_owned_by_another_store(): void
    {
        $foreign = $this->category(Store::factory()->create()->id, 'Asing');
        $this->authenticate();

        $this->postJson('/api/sync/push', [
            'categories' => [['id' => $foreign->id, 'name' => 'Ambil Alih']],
        ])->assertUnprocessable()->assertJsonValidationErrors(['categories.0.id']);

        $this->postJson('/api/sync/push', ['deleted_categories' => [$foreign->id]])
            ->assertOk()
            ->assertJsonPath('data.deleted_categories.0.status', 'missing');

        $this->assertSame('Asing', $foreign->fresh()->name);
    }

    public function test_newly_registered_store_starts_without_categories(): void
    {
        Notification::fake();
        $this->category(Store::factory()->create()->id, 'Minuman');

        $token = $this->postJson('/api/auth/register', [
            'name' => 'Sari',
            'store_name' => 'Toko Sari',
            'email' => 'sari@example.com',
            'password' => 'rahasia123',
            'password_confirmation' => 'rahasia123',
            'website' => '',
            'device_name' => 'Chrome di Windows',
            'device_id' => 'client-kategori-1',
            'device_type' => 'desktop',
            'device_os' => 'Windows',
            'device_browser' => 'Chrome',
        ])->assertCreated()->json('data.token');

        $this->withToken($token)->getJson('/api/categories')->assertOk()->assertJsonCount(0, 'data');
        $this->withToken($token)->getJson('/api/sync/pull')->assertOk()->assertJsonCount(0, 'data.categories');
        $this->withToken($token)->postJson('/api/categories', ['name' => 'Minuman'])
            ->assertCreated()
            ->assertJsonPath('data.sort_order', 1);
    }
}

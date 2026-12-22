<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class CategoryBackfillMigrationTest extends TestCase
{
    use RefreshDatabase;

    private function runMigration(): void
    {
        $migration = require database_path('migrations/2026_12_22_000500_create_categories_table.php');
        $migration->up();
    }

    private function legacyProduct(string $storeId, ?string $category, ?string $categoryId = null): Product
    {
        $product = Product::factory()->create(['store_id' => $storeId]);
        // Tulis langsung seperti data lama: teks kategori, tanpa kategori sungguhan.
        DB::table('products')->where('id', $product->id)->update([
            'category' => $category,
            'category_id' => $categoryId,
        ]);

        return $product;
    }

    public function test_legacy_text_categories_become_real_categories_per_store_and_rerun_is_safe(): void
    {
        $storeA = Store::factory()->create()->id;
        $storeB = Store::factory()->create()->id;

        $kopi = $this->legacyProduct($storeA, 'minuman');
        $teh = $this->legacyProduct($storeA, ' Minuman ');
        $susu = $this->legacyProduct($storeA, 'MINUMAN');
        $keripik = $this->legacyProduct($storeA, 'snack', (string) Str::uuid()); // id yatim dari klien lama
        $bubuk = $this->legacyProduct($storeA, 'Kopi Bubuk');
        $bubuk2 = $this->legacyProduct($storeA, 'kopi bubuk');
        $tanpa = $this->legacyProduct($storeA, null);
        $semua = $this->legacyProduct($storeA, 'all');
        $beras = $this->legacyProduct($storeB, 'sembako');
        $tehB = $this->legacyProduct($storeB, 'minuman');

        $existing = Category::create(['store_id' => $storeA, 'name' => 'Makanan', 'sort_order' => 1]);
        $nasi = $this->legacyProduct($storeA, 'makanan');
        $pinned = $this->legacyProduct($storeA, 'snack', $existing->id); // sudah punya kategori valid

        $this->runMigration();

        $namesA = Category::where('store_id', $storeA)->orderBy('sort_order')->pluck('name')->all();
        $this->assertSame(['Makanan', 'Minuman', 'Snack', 'Kopi Bubuk'], $namesA);
        $this->assertSame(['Minuman', 'Sembako'], Category::where('store_id', $storeB)->orderBy('sort_order')->pluck('name')->all());

        $idOf = fn (string $storeId, string $name) => Category::where('store_id', $storeId)
            ->where('normalized_name', mb_strtolower($name))
            ->value('id');

        foreach ([$kopi, $teh, $susu] as $product) {
            $this->assertSame($idOf($storeA, 'Minuman'), $product->fresh()->category_id);
        }
        $this->assertSame($idOf($storeA, 'Snack'), $keripik->fresh()->category_id);
        $this->assertSame($idOf($storeA, 'Kopi Bubuk'), $bubuk->fresh()->category_id);
        $this->assertSame($idOf($storeA, 'Kopi Bubuk'), $bubuk2->fresh()->category_id);
        $this->assertSame($existing->id, $nasi->fresh()->category_id);
        $this->assertSame($existing->id, $pinned->fresh()->category_id);
        $this->assertNull($tanpa->fresh()->category_id);
        $this->assertNull($semua->fresh()->category_id);
        $this->assertSame($idOf($storeB, 'Sembako'), $beras->fresh()->category_id);
        $this->assertSame($idOf($storeB, 'Minuman'), $tehB->fresh()->category_id);
        $this->assertNotSame($idOf($storeA, 'Minuman'), $idOf($storeB, 'Minuman'));

        // Teks lama tetap utuh sebagai cadangan.
        $this->assertSame(' Minuman ', DB::table('products')->where('id', $teh->id)->value('category'));

        $before = DB::table('products')->orderBy('id')->pluck('category_id', 'id')->all();
        $categoriesBefore = DB::table('categories')->orderBy('id')->get(['id', 'name', 'sort_order'])->toArray();

        $this->runMigration();

        $this->assertSame($before, DB::table('products')->orderBy('id')->pluck('category_id', 'id')->all());
        $this->assertEquals($categoriesBefore, DB::table('categories')->orderBy('id')->get(['id', 'name', 'sort_order'])->toArray());
    }

    public function test_rerun_does_not_reassign_products_whose_category_was_removed_through_the_app(): void
    {
        $storeId = $this->authenticate()->store_id;
        $product = $this->legacyProduct($storeId, 'minuman');

        $this->runMigration();
        $categoryId = $product->fresh()->category_id;
        $this->assertNotNull($categoryId);

        $this->deleteJson("/api/categories/{$categoryId}")->assertOk();
        $this->assertNull($product->fresh()->category_id);

        $this->runMigration();

        $this->assertNull($product->fresh()->category_id);
        $this->assertDatabaseCount('categories', 0);
    }
}

<?php

namespace Tests\Feature;

use App\Models\ModifierGroup;
use App\Models\Product;
use App\Models\Store;
use App\Models\TransactionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesModifiers;
use Tests\TestCase;

class CheckoutModifierTest extends TestCase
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
        $this->authenticate($this->storeId);

        $this->coffee = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 20,
        ]);
        $this->sugar = $this->modifierGroup($this->storeId, 'Level Gula', 1, 1, [['Normal', 0], ['Less Sugar', 0]]);
        $this->extra = $this->modifierGroup($this->storeId, 'Extra', 0, 2, [
            ['Extra Shot', 5_000],
            ['Boba', 4_000],
            ['Keju', 3_000, false],
        ]);
        $this->attachGroups($this->coffee, $this->sugar, $this->extra);
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function checkout(array $items, float $amount, array $extra = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/transactions', [
            'items' => $items,
            'payments' => [['method' => 'cash', 'amount' => $amount, 'tendered_amount' => $amount]],
            ...$extra,
        ]);
    }

    public function test_effective_price_includes_modifiers_and_snapshot_is_saved(): void
    {
        $response = $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 2,
            // Harga & nama dari klien diabaikan pada checkout online.
            'modifiers' => [
                [...$this->pick($this->extra, 'Boba'), 'price' => 1, 'option_name' => 'Palsu'],
                $this->pick($this->sugar, 'Less Sugar'),
                $this->pick($this->extra, 'Extra Shot'),
            ],
        ]], 54_000);

        $response->assertCreated()
            ->assertJsonPath('data.subtotal', 54_000)
            ->assertJsonPath('data.total', 54_000)
            ->assertJsonPath('data.items.0.unit_price', 27_000)
            ->assertJsonPath('data.items.0.base_unit_price', 18_000)
            ->assertJsonPath('data.items.0.modifiers_total', 9_000)
            ->assertJsonPath('data.items.0.gross_amount', 54_000)
            ->assertJsonCount(3, 'data.items.0.modifiers')
            // Urut sesuai grup di produk lalu opsi di grup.
            ->assertJsonPath('data.items.0.modifiers.0.option_name', 'Less Sugar')
            ->assertJsonPath('data.items.0.modifiers.0.group_name', 'Level Gula')
            ->assertJsonPath('data.items.0.modifiers.1.option_name', 'Extra Shot')
            ->assertJsonPath('data.items.0.modifiers.1.price', 5000)
            ->assertJsonPath('data.items.0.modifiers.2.option_name', 'Boba')
            ->assertJsonPath('data.items.0.modifiers.2.price', 4000);

        $item = TransactionItem::query()->firstOrFail();
        $this->assertSame('27000.00', $item->unit_price);
        $this->assertSame('9000.00', $item->modifiers_total);
        $this->assertSame($this->extra->id, $item->modifiers[1]['group_id']);
        // Stok produk utama tetap berkurang sesuai qty.
        $this->assertEquals(18, (float) $this->coffee->fresh()->stock);
    }

    public function test_client_unit_price_is_base_price_without_double_counting(): void
    {
        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'unit_price' => 20_000,
            'modifiers' => [$this->pick($this->sugar, 'Normal'), $this->pick($this->extra, 'Extra Shot')],
        ]], 25_000)
            ->assertCreated()
            ->assertJsonPath('data.items.0.base_unit_price', 20_000)
            ->assertJsonPath('data.items.0.unit_price', 25_000)
            ->assertJsonPath('data.total', 25_000);
    }

    public function test_item_and_order_discount_apply_to_effective_gross(): void
    {
        // (18.000 + 5.000) x 2 = 46.000; diskon item 10% = 4.600; diskon pesanan 1.400.
        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 2,
            'discount' => ['type' => 'percent', 'value' => 10],
            'modifiers' => [$this->pick($this->sugar, 'Normal'), $this->pick($this->extra, 'Extra Shot')],
        ]], 40_000, ['order_discount' => ['type' => 'nominal', 'value' => 1_400]])
            ->assertCreated()
            ->assertJsonPath('data.subtotal', 46_000)
            ->assertJsonPath('data.item_discount_total', 4_600)
            ->assertJsonPath('data.items.0.discount_amount', 4_600)
            ->assertJsonPath('data.items.0.subtotal', 41_400)
            ->assertJsonPath('data.discount_total', 6_000)
            ->assertJsonPath('data.total', 40_000);
    }

    public function test_required_group_must_be_selected(): void
    {
        $this->checkout([['product_id' => $this->coffee->id, 'qty' => 1]], 18_000)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers'])
            ->assertJsonPath('errors', fn ($errors) => str_contains($errors['items.0.modifiers'][0], 'Level Gula'));

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_max_select_is_enforced(): void
    {
        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->sugar, 'Normal'), $this->pick($this->sugar, 'Less Sugar')],
        ]], 18_000)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers']);
    }

    public function test_unavailable_option_is_rejected_with_clear_message(): void
    {
        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->sugar, 'Normal'), $this->pick($this->extra, 'Keju')],
        ]], 21_000)
            ->assertUnprocessable()
            ->assertJsonPath('errors', fn ($errors) => ($errors['items.0.modifiers.1.option_id'][0] ?? '') === 'Pilihan "Keju" sedang habis.');
    }

    public function test_option_from_another_store_or_unattached_group_is_rejected(): void
    {
        $otherStore = Store::factory()->create()->id;
        $foreign = $this->modifierGroup($otherStore, 'Topping', 0, 1, [['Keju', 0]]);
        $unattached = $this->modifierGroup($this->storeId, 'Ukuran', 0, 1, [['Besar', 2_000]]);

        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->sugar, 'Normal'), $this->pick($foreign, 'Keju')],
        ]], 18_000)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers.1.option_id']);

        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->sugar, 'Normal'), $this->pick($unattached, 'Besar')],
        ]], 20_000)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers.1.option_id']);

        // group_id tidak cocok dengan opsinya.
        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [['option_id' => $this->option($this->sugar, 'Normal')->id, 'group_id' => $this->extra->id]],
        ]], 18_000)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers.0.group_id']);

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_modifier_payload_structure_is_validated(): void
    {
        $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [['option_id' => 'bukan-uuid']],
        ]], 18_000)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers.0.option_id', 'items.0.modifiers.0.group_id']);
    }

    public function test_products_without_groups_keep_working_with_old_payload(): void
    {
        $tea = Product::factory()->create([
            'store_id' => $this->storeId,
            'name' => 'Es Teh',
            'price' => 8_000,
            'stock' => 10,
        ]);

        $this->checkout([['product_id' => $tea->id, 'qty' => 2]], 16_000)
            ->assertCreated()
            ->assertJsonPath('data.total', 16_000)
            ->assertJsonPath('data.items.0.unit_price', 8_000)
            ->assertJsonPath('data.items.0.modifiers', [])
            ->assertJsonPath('data.items.0.modifiers_total', 0);

        // Produk tanpa grup tidak boleh menerima pilihan.
        $this->checkout([[
            'product_id' => $tea->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->extra, 'Boba')],
        ]], 12_000)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers']);
    }

    public function test_receipt_contains_modifiers(): void
    {
        $id = $this->checkout([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->pick($this->sugar, 'Less Sugar'), $this->pick($this->extra, 'Extra Shot')],
        ]], 23_000)->assertCreated()->json('data.id');

        $response = $this->getJson("/api/transactions/{$id}/receipt")
            ->assertOk()
            ->assertJsonPath('data.items.0.base_unit_price', 18_000)
            ->assertJsonPath('data.items.0.unit_price', 23_000)
            ->assertJsonPath('data.items.0.modifiers_total', 5_000)
            ->assertJsonPath('data.items.0.modifiers.0.option_name', 'Less Sugar')
            ->assertJsonPath('data.items.0.modifiers_label', 'Less Sugar, Extra Shot (Rp5.000)');

        $this->assertStringContainsString("Kopi Susu\n  + Less Sugar, Extra Shot (Rp5.000)\n1 x Rp23.000 = Rp23.000", $response->json('data.text'));

        $this->getJson("/api/transactions/{$id}")
            ->assertOk()
            ->assertJsonPath('data.items.0.modifiers.1.option_name', 'Extra Shot');
    }
}

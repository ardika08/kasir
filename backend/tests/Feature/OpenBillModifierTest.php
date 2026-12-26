<?php

namespace Tests\Feature;

use App\Models\ModifierGroup;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesModifiers;
use Tests\TestCase;

class OpenBillModifierTest extends TestCase
{
    use CreatesModifiers;
    use RefreshDatabase;

    private Product $geprek;

    private ModifierGroup $spicy;

    private ModifierGroup $topping;

    protected function setUp(): void
    {
        parent::setUp();

        $storeId = Store::factory()->create()->id;
        $this->authenticate($storeId, User::ROLE_CASHIER);

        $this->geprek = Product::factory()->create([
            'store_id' => $storeId,
            'name' => 'Ayam Geprek',
            'price' => 22_000,
            'stock' => 10,
        ]);
        $this->spicy = $this->modifierGroup($storeId, 'Level Pedas', 1, 1, [['Level 1', 0], ['Level 3', 0]]);
        $this->topping = $this->modifierGroup($storeId, 'Topping', 0, 3, [['Keju', 3_000], ['Telur', 4_000]]);
        $this->attachGroups($this->geprek, $this->spicy, $this->topping);
    }

    public function test_open_bill_create_update_and_complete_carry_modifiers(): void
    {
        $bill = $this->postJson('/api/open-bills', [
            'customer_name' => 'Meja 3',
            'items' => [[
                'product_id' => $this->geprek->id,
                'qty' => 2,
                'modifiers' => [$this->pick($this->spicy, 'Level 3'), $this->pick($this->topping, 'Keju')],
            ]],
        ])->assertCreated()
            ->assertJsonPath('data.total', 50_000)
            ->assertJsonPath('data.items.0.unit_price', 25_000)
            ->assertJsonPath('data.items.0.base_unit_price', 22_000)
            ->assertJsonPath('data.items.0.modifiers_total', 3_000)
            ->assertJsonPath('data.items.0.modifiers.0.option_name', 'Level 3')
            ->json('data.id');

        $this->putJson("/api/open-bills/{$bill}", [
            'customer_name' => 'Meja 3',
            'items' => [[
                'product_id' => $this->geprek->id,
                'qty' => 1,
                'modifiers' => [
                    $this->pick($this->spicy, 'Level 1'),
                    $this->pick($this->topping, 'Keju'),
                    $this->pick($this->topping, 'Telur'),
                ],
            ]],
        ])->assertOk()
            ->assertJsonPath('data.total', 29_000)
            ->assertJsonCount(3, 'data.items.0.modifiers');

        // Wajib pilih level pedas juga berlaku di open bill.
        $this->putJson("/api/open-bills/{$bill}", [
            'items' => [['product_id' => $this->geprek->id, 'qty' => 1]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['items.0.modifiers']);

        $this->postJson("/api/open-bills/{$bill}/complete", [
            'payments' => [['method' => 'cash', 'amount' => 29_000]],
        ])->assertCreated()
            ->assertJsonPath('data.total', 29_000)
            ->assertJsonPath('data.source', 'open_bill')
            ->assertJsonPath('data.items.0.unit_price', 29_000)
            ->assertJsonPath('data.items.0.base_unit_price', 22_000)
            ->assertJsonPath('data.items.0.modifiers_total', 7_000)
            ->assertJsonPath('data.items.0.modifiers.2.option_name', 'Telur');

        $this->assertEquals(9, (float) $this->geprek->fresh()->stock);
    }
}

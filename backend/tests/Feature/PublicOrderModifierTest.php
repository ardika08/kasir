<?php

namespace Tests\Feature;

use App\Models\ModifierGroup;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Store;
use App\Services\Catalog\OrderConversionService;
use App\Services\Catalog\OrderWhatsAppMessageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\Concerns\CreatesModifiers;
use Tests\TestCase;

class PublicOrderModifierTest extends TestCase
{
    use CreatesModifiers;
    use RefreshDatabase;

    private Store $store;

    private Product $coffee;

    private ModifierGroup $sugar;

    private ModifierGroup $extra;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create([
            'name' => 'Warung Sinar Jaya',
            'catalog_slug' => 'warung-sinar-jaya',
        ]);
        $this->coffee = Product::factory()->create([
            'store_id' => $this->store->id,
            'name' => 'Kopi Susu',
            'price' => 18_000,
            'stock' => 10,
            'is_active' => true,
        ]);
        $this->sugar = $this->modifierGroup($this->store->id, 'Level Gula', 1, 1, [['Normal', 0], ['Less Sugar', 0]]);
        $this->extra = $this->modifierGroup($this->store->id, 'Extra', 0, 2, [
            ['Extra Shot', 3_000],
            ['Boba', 4_000],
            ['Keju', 2_000, false],
        ]);
        $this->attachGroups($this->coffee, $this->sugar, $this->extra);
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function order(array $items): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/catalog/warung-sinar-jaya/orders', [
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'items' => $items,
        ]);
    }

    private function optionId(ModifierGroup $group, string $name): array
    {
        return ['option_id' => $this->option($group, $name)->id];
    }

    public function test_public_catalog_lists_groups_with_public_fields_only(): void
    {
        $response = $this->getJson('/api/catalog/warung-sinar-jaya')->assertOk();

        $product = collect($response->json('data.products'))->firstWhere('id', $this->coffee->id);
        $this->assertCount(2, $product['modifier_groups']);
        $this->assertSame('Level Gula', $product['modifier_groups'][0]['name']);
        $this->assertSame(1, $product['modifier_groups'][0]['min_select']);
        $this->assertSame(['id', 'name', 'min_select', 'max_select', 'sort_order', 'options'], array_keys($product['modifier_groups'][0]));
        $this->assertSame(['id', 'name', 'price', 'is_available', 'sort_order'], array_keys($product['modifier_groups'][1]['options'][0]));
        $this->assertFalse($product['modifier_groups'][1]['options'][2]['is_available']);
    }

    public function test_client_price_is_ignored_and_snapshot_saved(): void
    {
        $response = $this->order([
            [
                'product_id' => $this->coffee->id,
                'qty' => 2,
                'modifiers' => [
                    [...$this->optionId($this->extra, 'Extra Shot'), 'price' => 0, 'option_name' => 'Gratis'],
                    $this->optionId($this->sugar, 'Less Sugar'),
                ],
            ],
            // Produk sama dengan pilihan berbeda boleh jadi baris terpisah.
            [
                'product_id' => $this->coffee->id,
                'qty' => 1,
                'modifiers' => [$this->optionId($this->sugar, 'Normal')],
            ],
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.total', 60_000)
            ->assertJsonCount(2, 'data.items');

        // Jangan bergantung pada indeks array: urutan baris item ditentukan
        // ORDER BY created_at, id (bukan urutan input), jadi cari per subtotal.
        $items = collect($response->json('data.items'));
        $withModifiers = $items->firstWhere('subtotal', 42_000);
        $plain = $items->firstWhere('subtotal', 18_000);

        $this->assertNotNull($withModifiers);
        $this->assertSame(21_000, $withModifiers['price']);
        $this->assertSame(18_000, $withModifiers['base_unit_price']);
        $this->assertSame(3_000, $withModifiers['modifiers_total']);
        $this->assertSame('Less Sugar', $withModifiers['modifiers'][0]['option_name']);
        $this->assertSame('Extra Shot', $withModifiers['modifiers'][1]['option_name']);
        $this->assertSame(3000, $withModifiers['modifiers'][1]['price']);

        $this->assertNotNull($plain);
        $this->assertSame(18_000, $plain['price']);
        $this->assertSame(18_000, $plain['subtotal']);

        $item = OrderItem::query()->where('subtotal', 42_000)->firstOrFail();
        $this->assertSame('Extra Shot', $item->modifiers[1]['option_name']);
    }

    public function test_required_group_and_availability_are_enforced(): void
    {
        $this->order([['product_id' => $this->coffee->id, 'qty' => 1]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.modifiers']);

        $this->order([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->optionId($this->sugar, 'Normal'), $this->optionId($this->extra, 'Keju')],
        ]])->assertUnprocessable()->assertJsonValidationErrors(['items.0.modifiers.1.option_id']);

        $this->order([[
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->optionId($this->sugar, 'Normal'), $this->optionId($this->sugar, 'Less Sugar')],
        ]])->assertUnprocessable()->assertJsonValidationErrors(['items.0.modifiers']);

        // Baris ganda dengan pilihan yang sama persis tetap ditolak.
        $line = [
            'product_id' => $this->coffee->id,
            'qty' => 1,
            'modifiers' => [$this->optionId($this->sugar, 'Normal')],
        ];
        $this->order([$line, $line])->assertUnprocessable()->assertJsonValidationErrors(['items.1.product_id']);

        // Stok dihitung dari total qty produk di semua baris.
        $this->order([
            [...$line, 'qty' => 6],
            ['product_id' => $this->coffee->id, 'qty' => 5, 'modifiers' => [$this->optionId($this->sugar, 'Less Sugar')]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['items.1.qty']);

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_order_conversion_and_whatsapp_message_carry_modifiers(): void
    {
        $orderId = $this->order([[
            'product_id' => $this->coffee->id,
            'qty' => 2,
            'modifiers' => [$this->optionId($this->sugar, 'Less Sugar'), $this->optionId($this->extra, 'Extra Shot')],
        ]])->assertCreated()->json('data.id');

        $order = Order::query()->findOrFail($orderId);
        $order->forceFill(['placed_at' => Carbon::parse('2026-10-19 09:15:00')])->save();

        $message = app(OrderWhatsAppMessageService::class)->build($order->fresh());
        $this->assertStringContainsString(
            "- Kopi Susu x2 — Rp42.000\n   + Less Sugar, Extra Shot (Rp3.000)\n*Total: Rp42.000*",
            $message,
        );

        $transaction = app(OrderConversionService::class)->convert($order, ['payment_method' => 'cash']);
        $item = $transaction->items->first();

        $this->assertEquals(42_000, (float) $transaction->total);
        $this->assertSame('21000.00', $item->unit_price);
        $this->assertSame('18000.00', $item->base_unit_price);
        $this->assertSame('3000.00', $item->modifiers_total);
        $this->assertSame('42000.00', $item->gross_amount);
        $this->assertSame('Less Sugar', $item->modifiers[0]['option_name']);
        $this->assertEquals(8, (float) $this->coffee->fresh()->stock);
    }
}

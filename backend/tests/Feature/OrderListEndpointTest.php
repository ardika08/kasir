<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class OrderListEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $this->authenticate($this->store->id);
    }

    public function test_it_lists_orders_for_the_store_with_items_new_first(): void
    {
        $completed = $this->order([
            'status' => 'completed',
            'buyer_name' => 'Bu Rina',
            'placed_at' => Carbon::parse('2026-10-18 16:20:00'),
        ]);
        $processing = $this->order([
            'status' => 'processing',
            'buyer_name' => 'Pak Budi',
            'placed_at' => Carbon::parse('2026-10-19 09:00:00'),
        ]);
        $new = $this->order([
            'status' => 'new',
            'buyer_name' => 'Bu Sari',
            'placed_at' => Carbon::parse('2026-10-19 10:00:00'),
        ]);
        $this->addItem($new, 'Kopi Susu Gula Aren', 2, 18_000);
        $this->addItem($new, 'Roti Bakar Cokelat', 1, 15_000);

        $this->order([
            'store_id' => (string) Str::uuid(),
            'buyer_name' => 'Pesanan Toko Lain',
        ]);

        $response = $this->getJson($this->url());

        $response->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.id', $new->id)
            ->assertJsonPath('data.1.id', $processing->id)
            ->assertJsonPath('data.2.id', $completed->id)
            ->assertJsonPath('data.0.buyer_name', 'Bu Sari')
            ->assertJsonPath('data.0.item_count', 3)
            ->assertJsonCount(2, 'data.0.items')
            ->assertJsonPath('meta.total', 3);
    }

    public function test_it_filters_orders_by_status_source_search_and_period(): void
    {
        $this->order([
            'status' => 'new',
            'source' => 'catalog',
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'placed_at' => Carbon::parse('2026-10-19 09:00:00'),
        ]);
        $this->order([
            'status' => 'completed',
            'source' => 'whatsapp',
            'buyer_name' => 'Pak Budi',
            'buyer_phone' => '0813-3333-4444',
            'placed_at' => Carbon::parse('2026-10-17 09:00:00'),
        ]);
        $this->order([
            'status' => 'completed',
            'source' => 'catalog',
            'buyer_name' => 'Bu Rina',
            'buyer_phone' => '0821-5555-6666',
            'placed_at' => Carbon::parse('2026-10-18 09:00:00'),
        ]);

        $this->getJson($this->url(['status' => 'completed']))
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson($this->url(['source' => 'whatsapp']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.buyer_name', 'Pak Budi');

        $this->getJson($this->url(['q' => '0813']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.buyer_name', 'Pak Budi');

        $this->getJson($this->url(['from' => '2026-10-18', 'to' => '2026-10-18']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.buyer_name', 'Bu Rina');
    }

    public function test_it_paginates_orders(): void
    {
        foreach (range(1, 3) as $index) {
            $this->order([
                'order_number' => "ORD-PAGE-{$index}",
                'placed_at' => Carbon::parse("2026-10-1{$index} 09:00:00"),
            ]);
        }

        $response = $this->getJson($this->url(['per_page' => 2]));

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.last_page', 2);

        $this->getJson($this->url(['per_page' => 2, 'page' => 2]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.current_page', 2);
    }

    public function test_it_validates_list_parameters(): void
    {
        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson('/api/orders')->assertOk();

        $this->getJson($this->url(['status' => 'unknown']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        $this->getJson($this->url(['from' => '2026-10-20', 'to' => '2026-10-19']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['to']);

        $this->getJson($this->url(['per_page' => 101]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['per_page']);
    }

    public function test_it_returns_order_detail_with_items(): void
    {
        $order = $this->order();
        $this->addItem($order, 'Kopi Susu Gula Aren', 2, 18_000);
        $this->addItem($order, 'Roti Bakar Cokelat', 1, 15_000);

        $response = $this->getJson("/api/orders/{$order->id}?".http_build_query([
            'store_id' => $this->store->id,
        ]));

        $response->assertOk()
            ->assertJsonPath('data.id', $order->id)
            ->assertJsonPath('data.buyer_name', 'Bu Sari')
            ->assertJsonPath('data.status', 'new')
            ->assertJsonCount(2, 'data.items');

        $names = collect($response->json('data.items'))->pluck('name')->all();

        $this->assertContains('Kopi Susu Gula Aren', $names);
        $this->assertContains('Roti Bakar Cokelat', $names);
    }

    public function test_detail_returns_not_found_for_another_store(): void
    {
        $order = $this->order();

        $this->getJson("/api/orders/{$order->id}?".http_build_query([
            'store_id' => (string) Str::uuid(),
        ]))->assertNotFound();

        // store_id opsional: tanpa store_id memakai toko akun.
        $this->getJson("/api/orders/{$order->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $order->id);
    }

    private function order(array $overrides = []): Order
    {
        return Order::query()->create(array_merge([
            'store_id' => $this->store->id,
            'order_number' => 'ORD-'.strtoupper(Str::random(10)),
            'status' => 'new',
            'source' => 'catalog',
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'subtotal' => 0,
            'total' => 0,
            'item_count' => 0,
            'placed_at' => now(),
        ], $overrides));
    }

    private function addItem(
        Order $order,
        string $name,
        int $qty,
        int $price,
    ): OrderItem {
        $order->forceFill([
            'item_count' => $order->item_count + $qty,
            'subtotal' => $order->subtotal + ($qty * $price),
            'total' => $order->total + ($qty * $price),
        ])->save();

        return $order->items()->create([
            'name' => $name,
            'sku' => strtoupper(Str::random(8)),
            'unit' => 'pcs',
            'price' => $price,
            'quantity' => $qty,
            'subtotal' => $qty * $price,
        ]);
    }

    private function url(array $query = []): string
    {
        return '/api/orders?'.http_build_query(array_merge([
            'store_id' => $this->store->id,
        ], $query));
    }
}

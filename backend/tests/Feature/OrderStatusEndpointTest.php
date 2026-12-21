<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class OrderStatusEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $this->authenticate($this->store->id);
    }

    public function test_it_completes_a_new_order(): void
    {
        $order = $this->order();
        $order->items()->create([
            'name' => 'Kopi Susu Gula Aren',
            'unit' => 'pcs',
            'price' => 18_000,
            'quantity' => 2,
            'subtotal' => 36_000,
        ]);

        $response = $this->patchJson($this->url($order), [
            'status' => 'completed',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.id', $order->id)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('message', 'Pesanan ditandai selesai.');

        $order->refresh();

        $this->assertSame('completed', $order->status);
        $this->assertNotNull($order->processed_at);
    }

    public function test_it_moves_a_new_order_to_processing(): void
    {
        $order = $this->order();

        $this->patchJson($this->url($order), ['status' => 'processing'])
            ->assertOk()
            ->assertJsonPath('data.status', 'processing');

        $order->refresh();

        $this->assertSame('processing', $order->status);
        $this->assertNull($order->processed_at);
    }

    public function test_it_cancels_an_order(): void
    {
        $order = $this->order();

        $this->patchJson($this->url($order), ['status' => 'cancelled'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->assertNotNull($order->fresh());
    }

    public function test_completing_an_already_completed_order_is_idempotent(): void
    {
        $order = $this->order([
            'status' => 'completed',
            'processed_at' => now()->subMinute(),
        ]);
        $processedAt = $order->processed_at->toIso8601String();

        $this->patchJson($this->url($order), ['status' => 'completed'])
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('message', 'Pesanan sudah selesai.');

        $order->refresh();

        $this->assertSame($processedAt, $order->processed_at->toIso8601String());
    }

    public function test_a_completed_order_cannot_be_reopened(): void
    {
        $order = $this->order([
            'status' => 'completed',
            'processed_at' => now(),
        ]);

        $this->patchJson($this->url($order), ['status' => 'processing'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        $this->assertSame('completed', $order->fresh()->status);
    }

    public function test_a_cancelled_order_cannot_be_changed(): void
    {
        $order = $this->order(['status' => 'cancelled']);

        $this->patchJson($this->url($order), ['status' => 'completed'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        $this->assertSame('cancelled', $order->fresh()->status);
    }

    public function test_it_enforces_store_scope(): void
    {
        $order = $this->order();

        $this->patchJson("/api/orders/{$order->id}/status", [
            'store_id' => (string) Str::uuid(),
            'status' => 'completed',
        ])->assertForbidden();

        $this->assertSame('new', $order->fresh()->status);
    }

    public function test_it_validates_status_payload(): void
    {
        $order = $this->order();

        $this->patchJson("/api/orders/{$order->id}/status", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['store_id', 'status']);

        $this->patchJson($this->url($order), ['status' => 'done'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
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

    private function url(Order $order): string
    {
        return "/api/orders/{$order->id}/status?store_id={$this->store->id}";
    }
}

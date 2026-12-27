<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Store;
use App\Services\Catalog\OrderWhatsAppMessageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class OrderWhatsAppMessageServiceTest extends TestCase
{
    use RefreshDatabase;

    private OrderWhatsAppMessageService $service;

    protected function setUp(): void
    {
        parent::setUp();

        $this->service = app(OrderWhatsAppMessageService::class);
    }

    public function test_it_builds_a_compact_order_message(): void
    {
        $store = Store::factory()->create(['name' => 'Warung Sinar Jaya']);
        $order = $this->order($store, [
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'notes' => 'Ambil sore',
            'total' => 51_000,
            'placed_at' => Carbon::parse('2026-10-19 09:15:00'),
        ]);
        $order->items()->createMany([
            [
                'name' => 'Kopi Susu Gula Aren',
                'quantity' => 2,
                'subtotal' => 36_000,
                'price' => 18_000,
            ],
            [
                'name' => 'Roti Bakar Cokelat',
                'quantity' => 1,
                'subtotal' => 15_000,
                'price' => 15_000,
            ],
        ]);

        $message = $this->service->build($order->fresh());

        $this->assertStringContainsString('*Warung Sinar Jaya*', $message);
        $this->assertStringContainsString('Pesanan Baru · 19 Okt 2026, 09.15', $message);
        $this->assertStringContainsString('Bu Sari', $message);
        $this->assertStringContainsString('WhatsApp: 0812-3456-7890', $message);
        $this->assertStringContainsString('- Kopi Susu Gula Aren x2 — Rp36.000', $message);
        $this->assertStringContainsString('- Roti Bakar Cokelat x1 — Rp15.000', $message);
        $this->assertStringContainsString('*Total: Rp51.000*', $message);
        $this->assertStringContainsString('Catatan: Ambil sore', $message);
        $this->assertStringContainsString('Dibuat dengan KasirFlow', $message);
        $this->assertStringNotContainsString('https://', $message);
    }

    public function test_it_includes_the_catalog_url_when_provided(): void
    {
        $store = Store::factory()->create(['name' => 'Warung Sinar Jaya']);
        $order = $this->order($store, ['notes' => null]);
        $order->items()->create([
            'name' => 'Kopi Susu',
            'quantity' => 1,
            'price' => 18_000,
            'subtotal' => 18_000,
        ]);

        $message = $this->service->build($order, 'https://tokoku.id/katalog');

        $this->assertStringContainsString('Dibuat dengan KasirFlow · https://tokoku.id/katalog', $message);
        $this->assertStringNotContainsString('Catatan:', $message);
    }

    public function test_it_uses_placed_at_and_falls_back_to_created_at(): void
    {
        $store = Store::factory()->create();
        $placed = $this->order($store, [
            'placed_at' => Carbon::parse('2026-10-18 16:20:00'),
        ]);
        $placed->items()->create([
            'name' => 'Kopi Susu',
            'quantity' => 1,
            'price' => 18_000,
            'subtotal' => 18_000,
        ]);

        $this->assertStringContainsString(
            'Pesanan Baru · 18 Okt 2026, 16.20',
            $this->service->build($placed),
        );
    }

    private function order(Store $store, array $overrides = []): Order
    {
        return Order::query()->create(array_merge([
            'store_id' => $store->id,
            'order_number' => 'ORD-'.strtoupper(Str::random(8)),
            'status' => 'new',
            'source' => 'catalog',
            'buyer_name' => 'Bu Sari',
            'buyer_phone' => '0812-3456-7890',
            'notes' => 'Ambil sore',
            'subtotal' => 18_000,
            'total' => 18_000,
            'item_count' => 1,
            'placed_at' => now(),
        ], $overrides));
    }
}

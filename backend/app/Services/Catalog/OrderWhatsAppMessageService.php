<?php

namespace App\Services\Catalog;

use App\Models\Order;

class OrderWhatsAppMessageService
{
    public function build(Order $order, ?string $catalogUrl = null): string
    {
        $order->loadMissing(['items', 'store']);

        $placedAt = $order->placed_at ?? $order->created_at ?? now();
        $placedAt = $placedAt->copy()->locale('id');

        $blocks = [
            ['*'.$order->store->name.'*'],
            ['Pesanan Baru · '.$placedAt->translatedFormat('j M Y, H.i')],
            [$order->buyer_name, 'WhatsApp: '.$order->buyer_phone],
        ];

        $itemLines = $order->items->map(
            fn ($item) => '- '.$item->name.' x'.$item->quantity.' — '.$this->rupiah((float) $item->subtotal),
        )->all();

        $itemLines[] = '*Total: '.$this->rupiah((float) $order->total).'*';
        $blocks[] = $itemLines;

        if ($order->notes !== null && trim($order->notes) !== '') {
            $blocks[] = ['Catatan: '.trim($order->notes)];
        }

        $footer = 'Dibuat dengan KasirPro';

        if ($catalogUrl !== null && trim($catalogUrl) !== '') {
            $footer .= ' · '.trim($catalogUrl);
        }

        $blocks[] = [$footer];

        return collect($blocks)
            ->map(fn (array $lines) => implode("\n", $lines))
            ->implode("\n\n");
    }

    private function rupiah(float $amount): string
    {
        return 'Rp'.number_format($amount, 0, ',', '.');
    }
}

<?php

namespace App\Services\Catalog;

use App\Models\Order;
use App\Support\ModifierSnapshot;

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

        $itemLines = [];

        foreach ($order->items as $item) {
            $itemLines[] = '- '.$item->name.' x'.$item->quantity.' — '.$this->rupiah((float) $item->subtotal);

            // Pilihan produk (topping) di bawah item, mis. "   + Extra Shot (Rp3.000), Less Sugar".
            $modifiers = ModifierSnapshot::label($item->modifiers);
            if ($modifiers !== '') {
                $itemLines[] = '   + '.$modifiers;
            }
        }

        $itemLines[] = '*Total: '.$this->rupiah((float) $order->total).'*';
        $blocks[] = $itemLines;

        if ($order->notes !== null && trim($order->notes) !== '') {
            $blocks[] = ['Catatan: '.trim($order->notes)];
        }

        $footer = 'Dibuat dengan KasirFlow';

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

<?php

namespace App\Services\Catalog;

use App\Models\Order;
use Carbon\CarbonInterface;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrderNumberGenerator
{
    public function generate(string $storeId, CarbonInterface $placedAt): string
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $number = 'ORD-'.$placedAt->format('Ymd').'-'.strtoupper(Str::random(6));

            $exists = Order::query()
                ->where('store_id', $storeId)
                ->where('order_number', $number)
                ->exists();

            if (! $exists) {
                return $number;
            }
        }

        throw ValidationException::withMessages([
            'order_number' => 'Gagal membuat nomor pesanan unik. Coba lagi.',
        ]);
    }
}

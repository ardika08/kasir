<?php

namespace App\Services\Checkout;

use App\Models\Transaction;
use Carbon\CarbonInterface;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TransactionNumberGenerator
{
    public function generate(
        string $storeId,
        ?string $requestedNumber,
        CarbonInterface $occurredAt,
    ): string {
        $requestedNumber = $requestedNumber !== null ? trim($requestedNumber) : '';

        if ($requestedNumber !== '') {
            $exists = Transaction::withTrashed()
                ->where('store_id', $storeId)
                ->where('transaction_number', $requestedNumber)
                ->exists();

            if ($exists) {
                throw ValidationException::withMessages([
                    'transaction_number' => 'Nomor transaksi sudah digunakan.',
                ]);
            }

            return $requestedNumber;
        }

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $number = 'TRX-'.$occurredAt->format('Ymd').'-'.strtoupper(Str::random(6));

            $exists = Transaction::withTrashed()
                ->where('store_id', $storeId)
                ->where('transaction_number', $number)
                ->exists();

            if (! $exists) {
                return $number;
            }
        }

        throw ValidationException::withMessages([
            'transaction_number' => 'Gagal membuat nomor transaksi unik. Coba lagi.',
        ]);
    }
}

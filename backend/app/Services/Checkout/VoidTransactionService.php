<?php

namespace App\Services\Checkout;

use App\Models\Transaction;
use App\Services\Catalog\StockService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VoidTransactionService
{
    public function __construct(
        private readonly StockService $stock,
    ) {
    }

    /**
     * Batalkan transaksi berstatus completed dan kembalikan stok sekali saja.
     * Pemanggilan kedua pada transaksi yang sudah voided bersifat idempoten.
     */
    public function void(Transaction $transaction, int $userId, string $reason): Transaction
    {
        return DB::transaction(function () use ($transaction, $userId, $reason) {
            $locked = Transaction::query()
                ->whereKey($transaction->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === 'voided') {
                return $locked->load(['items', 'payments', 'voidedBy']);
            }

            if ($locked->status === 'open') {
                throw ValidationException::withMessages([
                    'status' => 'Open Bill belum dibayar dan tidak dapat dibatalkan dari halaman riwayat.',
                ]);
            }

            if ($locked->status !== 'completed') {
                throw ValidationException::withMessages([
                    'status' => 'Hanya transaksi berstatus selesai yang dapat dibatalkan.',
                ]);
            }

            $voidedAt = now();

            $locked->forceFill([
                'status' => 'voided',
                'voided_at' => $voidedAt,
                'voided_by' => $userId,
                'void_reason' => trim($reason),
            ])->save();

            $locked->load('items');

            foreach ($locked->items as $item) {
                if ($item->product_id === null) {
                    continue;
                }

                $this->stock->applyMovement(
                    $locked->store_id,
                    (string) $item->product_id,
                    (float) $item->qty,
                    StockService::TYPE_VOID,
                    'transaction',
                    $locked->id,
                    'Pembatalan transaksi '.$locked->transaction_number,
                    $voidedAt,
                    $userId,
                );
            }

            return $locked->load(['items', 'payments', 'voidedBy']);
        });
    }
}

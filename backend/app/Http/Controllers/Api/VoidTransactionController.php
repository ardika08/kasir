<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\VoidTransactionRequest;
use App\Http\Resources\TransactionResource;
use App\Models\Transaction;
use App\Services\Checkout\VoidTransactionService;

class VoidTransactionController extends Controller
{
    public function __invoke(
        VoidTransactionRequest $request,
        Transaction $transaction,
        VoidTransactionService $voids,
    ): TransactionResource {
        if ($transaction->store_id !== $request->user()->store_id) {
            abort(404, 'Transaksi tidak ditemukan.');
        }

        $alreadyVoided = $transaction->status === 'voided';

        $updated = $voids->void(
            $transaction,
            (int) $request->user()->id,
            (string) $request->validated('reason'),
        );

        return (new TransactionResource($updated))->additional([
            'message' => $alreadyVoided
                ? 'Transaksi sudah dibatalkan.'
                : 'Transaksi dibatalkan. Stok produk sudah dikembalikan.',
        ]);
    }
}

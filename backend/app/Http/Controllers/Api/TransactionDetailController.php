<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ShowTransactionRequest;
use App\Http\Resources\TransactionResource;
use App\Models\Transaction;

class TransactionDetailController extends Controller
{
    public function __invoke(
        ShowTransactionRequest $request,
        Transaction $transaction,
    ): TransactionResource {
        if ($transaction->store_id !== $request->user()->store_id) {
            abort(404, 'Transaksi tidak ditemukan.');
        }

        $transaction->load(['items', 'payments', 'voidedBy']);

        return new TransactionResource($transaction);
    }
}

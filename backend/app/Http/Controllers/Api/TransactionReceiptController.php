<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ShowTransactionRequest;
use App\Models\Transaction;
use App\Services\Receipt\ReceiptService;
use Illuminate\Http\JsonResponse;

class TransactionReceiptController extends Controller
{
    public function __invoke(
        ShowTransactionRequest $request,
        Transaction $transaction,
        ReceiptService $receipts,
    ): JsonResponse {
        if ($transaction->store_id !== $request->validated()['store_id']) {
            abort(404, 'Transaksi tidak ditemukan.');
        }

        return response()->json([
            'data' => $receipts->build($transaction),
        ]);
    }
}

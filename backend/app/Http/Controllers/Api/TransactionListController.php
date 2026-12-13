<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ListTransactionsRequest;
use App\Http\Resources\TransactionListResource;
use App\Models\Transaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;

class TransactionListController extends Controller
{
    public function __invoke(ListTransactionsRequest $request): JsonResponse
    {
        $data = $request->validated();
        $perPage = (int) ($data['per_page'] ?? 20);
        $keyword = trim((string) ($data['q'] ?? ''));
        $dataMode = $data['data_mode'] ?? 'real';

        $query = Transaction::query()
            ->where('store_id', $data['store_id'])
            ->withSum('items', 'qty')
            ->with('payments:id,transaction_id,method');

        if ($dataMode === 'real') {
            $query->real();
        } elseif ($dataMode === 'sample') {
            $query->sample();
        }

        if ($keyword !== '') {
            $query->where(function ($query) use ($keyword) {
                $query->whereLike('transaction_number', "%{$keyword}%")
                    ->orWhereLike('customer_name', "%{$keyword}%")
                    ->orWhereLike('cashier_name', "%{$keyword}%");
            });
        }

        if (! empty($data['from'])) {
            $query->where('occurred_at', '>=', Carbon::parse($data['from'])->startOfDay());
        }

        if (! empty($data['to'])) {
            $query->where('occurred_at', '<=', Carbon::parse($data['to'])->endOfDay());
        }

        $paginator = $query
            ->orderByDesc('occurred_at')
            ->orderByDesc('created_at')
            ->paginate($perPage);

        return response()->json([
            'data' => TransactionListResource::collection($paginator->items()),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
                'data_mode' => $dataMode,
            ],
        ]);
    }
}

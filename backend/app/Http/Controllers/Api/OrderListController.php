<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ListOrdersRequest;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;

class OrderListController extends Controller
{
    public function __invoke(ListOrdersRequest $request): JsonResponse
    {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $keyword = trim((string) ($data['q'] ?? ''));
        $perPage = (int) ($data['per_page'] ?? 20);

        $query = Order::query()
            ->where('store_id', $storeId)
            ->with([
                'items' => fn ($query) => $query->orderBy('created_at')->orderBy('id'),
                'transaction:id,transaction_number',
            ]);

        if (! empty($data['status'])) {
            $query->where('status', $data['status']);
        }

        if (! empty($data['source'])) {
            $query->where('source', $data['source']);
        }

        if ($keyword !== '') {
            $query->where(function ($query) use ($keyword) {
                $query->whereLike('order_number', "%{$keyword}%")
                    ->orWhereLike('buyer_name', "%{$keyword}%")
                    ->orWhereLike('buyer_phone', "%{$keyword}%");
            });
        }

        if (! empty($data['from'])) {
            $query->where('placed_at', '>=', Carbon::parse($data['from'])->startOfDay());
        }

        if (! empty($data['to'])) {
            $query->where('placed_at', '<=', Carbon::parse($data['to'])->endOfDay());
        }

        $paginator = $query
            ->orderByRaw("CASE status
                WHEN 'new' THEN 0
                WHEN 'processing' THEN 1
                WHEN 'completed' THEN 2
                ELSE 3
            END")
            ->orderByDesc('placed_at')
            ->orderByDesc('created_at')
            ->paginate($perPage);

        return response()->json([
            'data' => OrderResource::collection($paginator->items()),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
        ]);
    }
}

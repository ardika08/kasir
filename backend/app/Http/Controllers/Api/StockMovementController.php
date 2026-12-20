<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ListStockMovementsRequest;
use App\Http\Requests\Api\StoreStockMovementRequest;
use App\Http\Resources\ProductResource;
use App\Http\Resources\StockMovementResource;
use App\Models\Product;
use App\Models\StockMovement;
use App\Services\Catalog\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;

class StockMovementController extends Controller
{
    public function index(
        ListStockMovementsRequest $request,
        Product $product,
    ): JsonResponse {
        $data = $request->validated();

        $this->ensureStore($product, $data['store_id']);

        $paginator = StockMovement::query()
            ->where('store_id', $data['store_id'])
            ->where('product_id', $product->id)
            ->orderByDesc('occurred_at')
            ->orderByDesc('created_at')
            ->paginate((int) ($data['per_page'] ?? 20));

        return response()->json([
            'data' => StockMovementResource::collection($paginator->items()),
            'meta' => [
                'product_id' => $product->id,
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
        ]);
    }

    public function store(
        StoreStockMovementRequest $request,
        Product $product,
        StockService $stock,
    ): JsonResponse {
        $data = $request->validated();

        $this->ensureStore($product, $data['store_id']);

        $movement = $stock->applyMovement(
            $data['store_id'],
            $product->id,
            (float) $data['quantity'],
            $data['type'],
            'manual',
            null,
            $data['notes'] ?? null,
            isset($data['occurred_at']) ? Carbon::parse($data['occurred_at']) : null,
            $data['user_id'] ?? null,
        );

        $product->refresh()->load(['unit:id,name,abbreviation', 'supplier:id,name']);

        return response()->json([
            'data' => new StockMovementResource($movement),
            'product' => new ProductResource($product),
        ], 201);
    }

    private function ensureStore(Product $product, string $storeId): void
    {
        if ($product->store_id !== $storeId) {
            abort(404, 'Produk tidak ditemukan.');
        }
    }
}

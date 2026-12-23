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
        $storeId = $request->user()->store_id;

        $this->ensureStore($product, $storeId);

        $paginator = StockMovement::query()
            ->where('store_id', $storeId)
            ->where('product_id', $product->id)
            ->orderByDesc('occurred_at')
            ->orderByDesc('created_at')
            // Detik yang sama: id UUIDv7 buatan server berurutan waktu, jadi urutan tetap
            // deterministik di SQLite maupun MySQL (tanpa ini MySQL bebas mengacak).
            ->orderByDesc('id')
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
        $user = $request->user();
        $data = $request->validated();
        $storeId = $user->store_id;

        $this->ensureStore($product, $storeId);

        $movement = $stock->applyMovement(
            $storeId,
            $product->id,
            (float) $data['quantity'],
            $data['type'],
            'manual',
            null,
            $data['notes'] ?? null,
            isset($data['occurred_at']) ? Carbon::parse($data['occurred_at']) : null,
            $user->id,
        );

        $product->refresh()->load(Product::apiRelations());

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

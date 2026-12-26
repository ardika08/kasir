<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\SyncPullRequest;
use App\Http\Requests\Api\SyncPushRequest;
use App\Http\Resources\CategoryResource;
use App\Http\Resources\ModifierGroupResource;
use App\Http\Resources\OpenBillResource;
use App\Http\Resources\ProductResource;
use App\Http\Resources\StockMovementResource;
use App\Http\Resources\SupplierResource;
use App\Http\Resources\TransactionResource;
use App\Http\Resources\UnitResource;
use App\Services\Sync\SyncService;
use Illuminate\Http\JsonResponse;

class SyncController extends Controller
{
    public function __construct(private readonly SyncService $sync)
    {
    }

    public function push(SyncPushRequest $request): JsonResponse
    {
        return response()->json($this->sync->push($request->validated(), $request->user()));
    }

    public function pull(SyncPullRequest $request): JsonResponse
    {
        $result = $this->sync->pull($request->validated(), $request->user());

        // "categories" hanya dikirim bila tabel kategori sudah ada; klien memakainya
        // sebagai tanda server sudah mendukung kategori.
        $categories = $result['categories_ready']
            ? ['categories' => CategoryResource::collection($result['categories'])]
            : [];

        return response()->json([
            'data' => [
                ...$categories,
                'units' => UnitResource::collection($result['units']),
                'suppliers' => SupplierResource::collection($result['suppliers']),
                'products' => ProductResource::collection($result['products']),
                // Grup pilihan (topping) + opsi + product_ids; grup terhapus memiliki deleted_at.
                'modifier_groups' => ModifierGroupResource::collection($result['modifier_groups']),
                'deleted_modifier_groups' => $result['modifier_groups']
                    ->filter(fn ($group) => $group->trashed())
                    ->pluck('id')
                    ->values()
                    ->all(),
                'stock_movements' => StockMovementResource::collection($result['stock_movements']),
                'open_bills' => OpenBillResource::collection($result['open_bills']),
                'transactions' => TransactionResource::collection($result['transactions']),
            ],
            'meta' => $result['meta'],
        ]);
    }
}

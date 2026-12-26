<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ProductSearchRequest;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

class ProductSearchController extends Controller
{
    public function __invoke(ProductSearchRequest $request): JsonResponse
    {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $keyword = trim((string) ($data['q'] ?? ''));
        $barcode = trim((string) ($data['barcode'] ?? ''));
        $limit = (int) ($data['limit'] ?? 20);

        $query = Product::query()
            ->where('store_id', $storeId)
            ->where('is_active', true)
            ->with('modifierGroups:id');

        if ($barcode !== '') {
            $query->where('barcode', $barcode);
        } elseif ($keyword !== '') {
            $query->where(function (Builder $query) use ($keyword) {
                $query->whereLike('name', "%{$keyword}%")
                    ->orWhereLike('sku', "%{$keyword}%")
                    ->orWhereLike('barcode', "%{$keyword}%");
            });
        }

        $products = $query
            ->orderBy('name')
            ->limit($limit)
            ->get();

        return response()->json([
            'data' => ProductResource::collection($products),
            'meta' => [
                'count' => $products->count(),
                'store_id' => $storeId,
                'q' => $keyword !== '' ? $keyword : null,
                'barcode' => $barcode !== '' ? $barcode : null,
                'limit' => $limit,
            ],
        ]);
    }
}

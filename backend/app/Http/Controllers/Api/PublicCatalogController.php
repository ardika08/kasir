<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CatalogProductResource;
use App\Models\Store;
use App\Services\Catalog\CatalogProductQuery;
use Illuminate\Http\JsonResponse;

class PublicCatalogController extends Controller
{
    public function __construct(private readonly CatalogProductQuery $catalog)
    {
    }

    public function __invoke(string $slug): JsonResponse
    {
        $store = Store::query()
            ->where('catalog_slug', $slug)
            ->first();

        if ($store === null) {
            return response()->json([
                'message' => 'Katalog tidak ditemukan.',
            ], 404);
        }

        if (! $store->catalog_active) {
            return response()->json([
                'message' => 'Katalog sedang tidak aktif.',
            ], 404);
        }

        $products = $this->catalog->forStore($store)
            // Grup pilihan (topping) + opsi; hanya field publik yang dikirim resource.
            ->with('modifierGroups.options')
            ->orderByRaw('COALESCE(catalog.is_featured, 0) DESC')
            ->orderByRaw('COALESCE(catalog.sort_order, 999999) ASC')
            ->orderBy('products.name')
            ->get();

        return response()->json([
            'data' => [
                'store' => [
                    'id' => $store->id,
                    'name' => $store->name,
                    'address' => $store->address,
                    'phone' => $store->phone,
                    'logo_url' => $store->logo_url,
                    'catalog_slug' => $store->catalog_slug,
                    'whatsapp_number' => $store->catalog_whatsapp_number ?: $store->phone,
                ],
                'products' => CatalogProductResource::collection($products),
            ],
            'meta' => [
                'count' => $products->count(),
            ],
        ]);
    }
}

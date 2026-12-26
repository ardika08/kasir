<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ListProductsRequest;
use App\Http\Requests\Api\ShowProductRequest;
use App\Http\Requests\Api\StoreProductPhotoRequest;
use App\Http\Requests\Api\StoreProductRequest;
use App\Http\Requests\Api\UpdateProductRequest;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use App\Services\Catalog\CategoryService;
use App\Services\Catalog\ModifierGroupService;
use App\Services\Catalog\ProductPhotoService;
use App\Services\Catalog\StockService;
use App\Support\CategorySchema;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ProductController extends Controller
{
    public function __construct(
        private readonly StockService $stock,
        private readonly CategoryService $categories,
        private readonly ModifierGroupService $modifierGroups,
    ) {
    }

    public function index(ListProductsRequest $request): JsonResponse
    {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $keyword = trim((string) ($data['q'] ?? ''));

        $query = Product::query()
            ->where('store_id', $storeId)
            ->with(Product::apiRelations());

        if ($keyword !== '') {
            $query->where(function ($query) use ($keyword) {
                $query->whereLike('name', "%{$keyword}%")
                    ->orWhereLike('sku', "%{$keyword}%")
                    ->orWhereLike('barcode', "%{$keyword}%");
            });
        }

        if (! empty($data['category_id'])) {
            $query->where('category_id', $data['category_id']);
        }

        if (! empty($data['supplier_id'])) {
            $query->where('supplier_id', $data['supplier_id']);
        }

        if (array_key_exists('is_active', $data) && $data['is_active'] !== null) {
            $query->where('is_active', (bool) $data['is_active']);
        }

        $paginator = $query
            ->orderBy('name')
            ->paginate((int) ($data['per_page'] ?? 20));

        return response()->json([
            'data' => ProductResource::collection($paginator->items()),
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

    public function store(
        StoreProductRequest $request,
        ProductPhotoService $photos,
    ): JsonResponse {
        $user = $request->user();
        $storeId = $user->store_id;
        $data = $request->validated();
        $photo = $request->file('photo');

        $product = new Product;
        $product->fill([
            'store_id' => $storeId,
            'unit_id' => $data['unit_id'] ?? null,
            'category_id' => $this->resolveCategoryId($storeId, $data),
            // Teks lama tidak lagi diisi; kategori ditentukan lewat category_id.
            'category' => $this->legacyTextBeforeMigration($data),
            'supplier_id' => $data['supplier_id'] ?? null,
            'name' => $data['name'],
            'sku' => $data['sku'] ?? null,
            'barcode' => $data['barcode'] ?? null,
            'price' => $data['price'],
            'cost_price' => $data['cost_price'] ?? 0,
            'stock' => $data['stock'] ?? 0,
            'min_stock' => $data['min_stock'] ?? 0,
            'is_active' => $data['is_active'] ?? true,
            'is_sample' => $data['is_sample'] ?? false,
        ]);

        if (empty($product->sku)) {
            $product->sku = $this->generateSku($storeId);
        }

        $groupIds = $this->requestedModifierGroupIds($storeId, $data);

        // Produk + grup pilihan + stok awal atomik: gagal tempel grup = produk batal.
        DB::transaction(function () use ($product, $groupIds, $user) {
            $product->save();

            if ($groupIds !== null) {
                $this->modifierGroups->syncGroupsForProduct($product, $groupIds);
            }

            $this->stock->recordInitial($product, $user->id);
        });

        // Foto setelah commit agar file tidak tertinggal bila simpan produk gagal.
        if ($photo !== null) {
            $photos->replaceForProduct($product, $photo);
        }

        $product->load(Product::apiRelations());

        return (new ProductResource($product))
            ->response()
            ->setStatusCode(201);
    }

    public function show(ShowProductRequest $request, Product $product): ProductResource
    {
        $this->ensureStore($request, $product);

        $product->load(Product::apiRelations());

        return new ProductResource($product);
    }

    public function update(
        UpdateProductRequest $request,
        Product $product,
        ProductPhotoService $photos,
    ): ProductResource {
        $user = $request->user();
        $storeId = $user->store_id;
        $data = $request->validated();

        $this->ensureStore($request, $product);

        $groupIds = $this->requestedModifierGroupIds($storeId, $data);

        $product = DB::transaction(function () use ($product, $data, $storeId, $user, $groupIds) {
            // Kunci baris produk: simpan produk + pivot grup tidak bertabrakan
            // dengan penyimpanan lain untuk produk yang sama.
            $product = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();

            if (array_key_exists('category_id', $data) || array_key_exists('category', $data)) {
                $product->category_id = $this->resolveCategoryId($storeId, $data);
                $product->category = $this->legacyTextBeforeMigration($data);
            }

            $optional = [
                'unit_id',
                'supplier_id',
                'name',
                'barcode',
                'price',
                'cost_price',
                'min_stock',
                'is_active',
            ];

            $requestedStock = array_key_exists('stock', $data) && $data['stock'] !== null
                ? round((float) $data['stock'], 3)
                : null;

            foreach ($optional as $field) {
                if (array_key_exists($field, $data)) {
                    $product->{$field} = $data[$field];
                }
            }

            if (array_key_exists('sku', $data) && ! empty($data['sku'])) {
                $product->sku = $data['sku'];
            }

            if (empty($product->sku)) {
                $product->sku = $this->generateSku($storeId);
            }

            $product->save();

            if ($groupIds !== null) {
                $this->modifierGroups->syncGroupsForProduct($product, $groupIds);
            }

            $currentStock = round((float) $product->stock, 3);

            if ($requestedStock !== null && abs($requestedStock - $currentStock) > 0.0005) {
                $this->stock->applyMovement(
                    $storeId,
                    $product->id,
                    round($requestedStock - $currentStock, 3),
                    StockService::TYPE_ADJUSTMENT,
                    'product',
                    $product->id,
                    'Perubahan stok via edit produk',
                    null,
                    $user->id,
                );

                $product->refresh();
            }

            return $product;
        });

        // Foto setelah commit agar file tidak tertinggal bila simpan produk gagal.
        $photo = $request->file('photo');

        if ($photo !== null) {
            $photos->replaceForProduct($product, $photo);
        }

        $product->load(Product::apiRelations());

        return new ProductResource($product);
    }

    public function destroy(
        ShowProductRequest $request,
        Product $product,
        ProductPhotoService $photos,
    ): Response {
        $this->ensureStore($request, $product);

        $photos->deleteByUrl($product->image_url, (string) $product->store_id);
        $product->delete();

        return response()->noContent();
    }

    public function uploadPhoto(
        StoreProductPhotoRequest $request,
        Product $product,
        ProductPhotoService $photos,
    ): ProductResource {
        $this->ensureStore($request, $product);

        $photo = $request->file('photo');
        if ($photo !== null) {
            $photos->replaceForProduct($product, $photo);
        }

        $product->refresh()->load(Product::apiRelations());

        return new ProductResource($product);
    }

    public function destroyPhoto(
        ShowProductRequest $request,
        Product $product,
        ProductPhotoService $photos,
    ): ProductResource {
        $this->ensureStore($request, $product);

        $photos->removeForProduct($product);

        $product->refresh()->load(Product::apiRelations());

        return new ProductResource($product);
    }

    private function ensureStore(Request $request, Product $product): void
    {
        if ($product->store_id !== $request->user()->store_id) {
            abort(404, 'Produk tidak ditemukan.');
        }
    }

    /**
     * category_id (sudah divalidasi milik toko) diutamakan; klien lama yang hanya
     * mengirim teks "category" dipetakan ke kategori toko dengan nama yang sama.
     *
     * @param  array<string, mixed>  $data
     */
    private function resolveCategoryId(string $storeId, array $data): ?string
    {
        if (array_key_exists('category_id', $data)) {
            return $data['category_id'] ?: null;
        }

        return $this->categories->resolveLegacyText($storeId, $data['category'] ?? null);
    }

    /**
     * Sebelum migrasi kategori dijalankan, teks dari klien lama tetap disimpan
     * supaya ikut dipindah menjadi kategori sungguhan oleh migrasi.
     *
     * @param  array<string, mixed>  $data
     */
    private function legacyTextBeforeMigration(array $data): ?string
    {
        if (CategorySchema::ready() || array_key_exists('category_id', $data)) {
            return null;
        }

        $text = trim((string) ($data['category'] ?? ''));

        return $text === '' ? null : $text;
    }

    /**
     * modifier_group_ids yang diminta (sudah dicek milik toko), atau null bila
     * tidak dikirim/null (artinya grup produk tidak diubah).
     *
     * @param  array<string, mixed>  $data
     * @return list<string>|null
     */
    private function requestedModifierGroupIds(string $storeId, array $data): ?array
    {
        if (! array_key_exists('modifier_group_ids', $data) || ! is_array($data['modifier_group_ids'])) {
            return null;
        }

        $ids = array_values(array_map('strval', $data['modifier_group_ids']));
        $this->modifierGroups->assertGroupsBelongToStore($storeId, $ids);

        return $ids;
    }

    private function generateSku(string $storeId): string
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $sku = 'SKU-'.strtoupper(Str::random(6));

            $exists = Product::withTrashed()
                ->where('store_id', $storeId)
                ->where('sku', $sku)
                ->exists();

            if (! $exists) {
                return $sku;
            }
        }

        return 'SKU-'.strtoupper(Str::random(10));
    }
}

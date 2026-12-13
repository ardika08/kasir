<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ListSuppliersRequest;
use App\Http\Requests\Api\ShowSupplierRequest;
use App\Http\Requests\Api\StoreSupplierRequest;
use App\Http\Requests\Api\UpdateSupplierRequest;
use App\Http\Resources\SupplierResource;
use App\Models\Product;
use App\Models\Supplier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class SupplierController extends Controller
{
    public function index(ListSuppliersRequest $request): JsonResponse
    {
        $data = $request->validated();
        $keyword = trim((string) ($data['q'] ?? ''));

        $query = Supplier::query()
            ->where('store_id', $data['store_id'])
            ->withCount('products');

        if ($keyword !== '') {
            $query->whereLike('name', "%{$keyword}%");
        }

        $paginator = $query
            ->orderBy('name')
            ->paginate((int) ($data['per_page'] ?? 20));

        return response()->json([
            'data' => SupplierResource::collection($paginator->items()),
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

    public function store(StoreSupplierRequest $request): JsonResponse
    {
        $data = $request->validated();

        $supplier = Supplier::create([
            'store_id' => $data['store_id'],
            'name' => $data['name'],
            'contact' => $data['contact'] ?? null,
            'notes' => $data['notes'] ?? null,
            'is_default' => false,
        ]);

        return (new SupplierResource($supplier->loadCount('products')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(ShowSupplierRequest $request, Supplier $supplier): SupplierResource
    {
        $this->ensureStore($supplier, $request->validated()['store_id']);

        return new SupplierResource($supplier->loadCount('products'));
    }

    public function update(UpdateSupplierRequest $request, Supplier $supplier): SupplierResource
    {
        $data = $request->validated();

        $this->ensureStore($supplier, $data['store_id']);

        foreach (['name', 'contact', 'notes'] as $field) {
            if (array_key_exists($field, $data)) {
                $supplier->{$field} = $data[$field];
            }
        }

        $supplier->save();

        return new SupplierResource($supplier->loadCount('products'));
    }

    public function destroy(ShowSupplierRequest $request, Supplier $supplier): Response
    {
        $data = $request->validated();

        $this->ensureStore($supplier, $data['store_id']);

        DB::transaction(function () use ($supplier) {
            Product::withTrashed()
                ->where('store_id', $supplier->store_id)
                ->where('supplier_id', $supplier->id)
                ->update(['supplier_id' => null]);

            $supplier->delete();
        });

        return response()->noContent();
    }

    private function ensureStore(Supplier $supplier, string $storeId): void
    {
        if ($supplier->store_id !== $storeId) {
            abort(404, 'Supplier tidak ditemukan.');
        }
    }
}

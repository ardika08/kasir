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
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SupplierController extends Controller
{
    public function index(ListSuppliersRequest $request): JsonResponse
    {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $keyword = trim((string) ($data['q'] ?? ''));

        $query = Supplier::query()
            ->where('store_id', $storeId)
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
        $storeId = $request->user()->store_id;
        $data = $request->validated();

        $supplier = Supplier::create([
            'store_id' => $storeId,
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
        $this->ensureStore($request, $supplier);

        return new SupplierResource($supplier->loadCount('products'));
    }

    public function update(UpdateSupplierRequest $request, Supplier $supplier): SupplierResource
    {
        $this->ensureStore($request, $supplier);
        $data = $request->validated();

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
        $this->ensureStore($request, $supplier);

        $usageCount = Product::query()
            ->where('store_id', $supplier->store_id)
            ->where('supplier_id', $supplier->id)
            ->count();

        if ($usageCount > 0) {
            throw ValidationException::withMessages([
                'supplier' => "Supplier \"{$supplier->name}\" masih dipakai oleh {$usageCount} produk dan tidak bisa dihapus.",
            ]);
        }

        DB::transaction(function () use ($supplier) {
            $supplier->delete();
        });

        return response()->noContent();
    }

    private function ensureStore(Request $request, Supplier $supplier): void
    {
        if ($supplier->store_id !== $request->user()->store_id) {
            abort(404, 'Supplier tidak ditemukan.');
        }
    }
}

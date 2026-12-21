<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreUnitRequest;
use App\Http\Requests\Api\UpdateUnitRequest;
use App\Http\Resources\UnitResource;
use App\Models\Unit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;

class UnitController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $units = Unit::query()
            ->where('store_id', $request->user()->store_id)
            ->withCount('products')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => UnitResource::collection($units),
            'meta' => ['count' => $units->count()],
        ]);
    }

    public function store(StoreUnitRequest $request): JsonResponse
    {
        $storeId = $request->user()->store_id;

        $unit = Unit::create([
            'store_id' => $storeId,
            'name' => $request->validated()['name'],
            'abbreviation' => $request->validated()['abbreviation'],
            'is_default' => false,
        ]);

        return (new UnitResource($unit->loadCount('products')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Unit $unit): UnitResource
    {
        $this->ensureStore($request, $unit);

        return new UnitResource($unit->loadCount('products'));
    }

    public function update(UpdateUnitRequest $request, Unit $unit): UnitResource
    {
        $this->ensureStore($request, $unit);

        $unit->fill($request->validated());
        $unit->save();

        return new UnitResource($unit->loadCount('products'));
    }

    public function destroy(Request $request, Unit $unit): Response
    {
        $this->ensureStore($request, $unit);

        $usageCount = $unit->products()->count();

        if ($usageCount > 0) {
            throw ValidationException::withMessages([
                'unit' => "Satuan \"{$unit->name}\" masih dipakai oleh {$usageCount} produk dan tidak bisa dihapus.",
            ]);
        }

        $unit->delete();

        return response()->noContent();
    }

    private function ensureStore(Request $request, Unit $unit): void
    {
        if ($unit->store_id !== $request->user()->store_id) {
            abort(404, 'Satuan tidak ditemukan.');
        }
    }
}

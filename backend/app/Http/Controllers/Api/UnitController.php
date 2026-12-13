<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreUnitRequest;
use App\Http\Requests\Api\UpdateUnitRequest;
use App\Http\Resources\UnitResource;
use App\Models\Unit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;

class UnitController extends Controller
{
    public function index(): JsonResponse
    {
        $units = Unit::query()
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
        $unit = Unit::create([
            'name' => $request->validated()['name'],
            'abbreviation' => $request->validated()['abbreviation'],
            'is_default' => false,
        ]);

        return (new UnitResource($unit->loadCount('products')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Unit $unit): UnitResource
    {
        return new UnitResource($unit->loadCount('products'));
    }

    public function update(UpdateUnitRequest $request, Unit $unit): UnitResource
    {
        $unit->fill($request->validated());
        $unit->save();

        return new UnitResource($unit->loadCount('products'));
    }

    public function destroy(Unit $unit): Response
    {
        $usageCount = $unit->products()->count();

        if ($usageCount > 0) {
            throw ValidationException::withMessages([
                'unit' => "Satuan \"{$unit->name}\" masih dipakai oleh {$usageCount} produk dan tidak bisa dihapus.",
            ]);
        }

        $unit->delete();

        return response()->noContent();
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreModifierGroupRequest;
use App\Http\Requests\Api\UpdateModifierGroupRequest;
use App\Http\Requests\Api\UpdateModifierOptionAvailabilityRequest;
use App\Http\Resources\ModifierGroupResource;
use App\Http\Resources\ModifierOptionResource;
use App\Models\ModifierGroup;
use App\Models\ModifierOption;
use App\Services\Catalog\ModifierGroupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ModifierGroupController extends Controller
{
    public function __construct(private readonly ModifierGroupService $groups)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $groups = $this->groups->ordered((string) $request->user()->store_id);

        return response()->json([
            'data' => ModifierGroupResource::collection($groups),
            'meta' => ['count' => $groups->count()],
        ]);
    }

    public function store(StoreModifierGroupRequest $request): JsonResponse
    {
        $result = $this->groups->save((string) $request->user()->store_id, null, $request->validated());

        return (new ModifierGroupResource($result['group']))
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateModifierGroupRequest $request, ModifierGroup $group): ModifierGroupResource
    {
        $result = $this->groups->save((string) $request->user()->store_id, $group, $request->validated());

        return new ModifierGroupResource($result['group']);
    }

    public function destroy(Request $request, ModifierGroup $group): JsonResponse
    {
        $this->groups->delete($group);

        return response()->json([
            'data' => [
                'id' => $group->id,
                'status' => 'deleted',
            ],
        ]);
    }

    /**
     * Tandai opsi tersedia/habis. Kasir boleh memakainya saat jualan.
     */
    public function availability(
        UpdateModifierOptionAvailabilityRequest $request,
        ModifierOption $option,
    ): ModifierOptionResource {
        $option = $this->groups->setAvailability($option, (bool) $request->validated()['is_available']);

        return new ModifierOptionResource($option);
    }
}

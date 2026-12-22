<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\MoveCategoryRequest;
use App\Http\Requests\Api\StoreCategoryRequest;
use App\Http\Requests\Api\UpdateCategoryRequest;
use App\Http\Resources\CategoryResource;
use App\Models\Category;
use App\Services\Catalog\CategoryService;
use App\Support\CategorySchema;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    public function __construct(private readonly CategoryService $categories)
    {
        CategorySchema::ensureReady();
    }

    public function index(Request $request): JsonResponse
    {
        $categories = $this->categories->ordered((string) $request->user()->store_id);

        return response()->json([
            'data' => CategoryResource::collection($categories),
            'meta' => ['count' => $categories->count()],
        ]);
    }

    public function store(StoreCategoryRequest $request): JsonResponse
    {
        $storeId = (string) $request->user()->store_id;
        $data = $request->validated();

        $category = Category::create([
            'store_id' => $storeId,
            'name' => $data['name'],
            'sort_order' => $data['sort_order'] ?? $this->categories->nextSortOrder($storeId),
        ]);

        return (new CategoryResource($category->loadCount('products')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Category $category): CategoryResource
    {
        return new CategoryResource($category->loadCount('products'));
    }

    public function update(UpdateCategoryRequest $request, Category $category): CategoryResource
    {
        $category->fill($request->validated());
        $category->save();

        return new CategoryResource($category->loadCount('products'));
    }

    public function move(MoveCategoryRequest $request, Category $category): JsonResponse
    {
        $categories = $this->categories->move($category, $request->validated()['direction']);

        return response()->json([
            'data' => CategoryResource::collection($categories),
            'meta' => ['count' => $categories->count()],
        ]);
    }

    public function destroy(Request $request, Category $category): JsonResponse
    {
        $affected = $this->categories->delete($category);

        return response()->json([
            'data' => [
                'id' => $category->id,
                'products_uncategorized' => $affected,
            ],
        ]);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\UpdateCatalogSettingsRequest;
use App\Models\Store;
use Illuminate\Http\JsonResponse;

class CatalogSettingsController extends Controller
{
    public function __invoke(UpdateCatalogSettingsRequest $request): JsonResponse
    {
        $data = $request->validated();
        $store = Store::query()->findOrFail($request->user()->store_id);

        $store->catalog_active = (bool) $data['is_active'];

        if (array_key_exists('whatsapp_number', $data)) {
            $number = $data['whatsapp_number'];
            $store->catalog_whatsapp_number = is_string($number) && trim($number) !== ''
                ? trim($number)
                : null;
        }

        $store->save();

        return response()->json([
            'data' => [
                'store_id' => $store->id,
                'is_active' => $store->catalog_active,
                'catalog_slug' => $store->catalog_slug,
                'whatsapp_number' => $store->catalog_whatsapp_number ?: $store->phone,
            ],
            'message' => $store->catalog_active
                ? 'Katalog diaktifkan.'
                : 'Katalog dinonaktifkan.',
        ]);
    }
}

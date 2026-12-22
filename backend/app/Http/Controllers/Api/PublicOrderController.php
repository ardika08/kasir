<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StorePublicOrderRequest;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use App\Models\Store;
use App\Services\Catalog\CatalogProductQuery;
use App\Services\Catalog\OrderNumberGenerator;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PublicOrderController extends Controller
{
    public function __construct(
        private readonly CatalogProductQuery $catalog,
        private readonly OrderNumberGenerator $numbers,
    ) {
    }

    public function __invoke(StorePublicOrderRequest $request, string $slug): JsonResponse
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

        $data = $request->validated();

        if (! empty($data['id'])) {
            $existing = Order::with('items')->find($data['id']);

            if ($existing !== null) {
                if ($existing->store_id !== $store->id) {
                    throw ValidationException::withMessages([
                        'id' => 'ID pesanan sudah digunakan.',
                    ]);
                }

                return response()->json([
                    'data' => new OrderResource($existing),
                    'message' => 'Pesanan sudah diterima.',
                ]);
            }
        }

        $requested = collect($data['items'])->keyBy('product_id');
        $products = $this->catalog->forStore($store)
            ->whereIn('products.id', $requested->keys())
            ->get()
            ->keyBy('id');

        if ($products->count() !== $requested->count()) {
            throw ValidationException::withMessages([
                'items' => 'Beberapa produk tidak tersedia di katalog.',
            ]);
        }

        $orderItems = [];
        $total = 0;
        $itemCount = 0;

        foreach ($data['items'] as $index => $line) {
            $product = $products->get($line['product_id']);
            $qty = round((float) $line['qty'], 3);

            if ($qty > (float) $product->stock + 0.0005) {
                throw ValidationException::withMessages([
                    "items.{$index}.qty" => "Stok {$product->name} tidak mencukupi untuk jumlah ini. Kurangi jumlahnya atau hubungi toko.",
                ]);
            }

            $subtotal = (float) round((float) $product->price * $qty);

            $orderItems[] = [
                'id' => (string) Str::uuid(),
                'product_id' => $product->id,
                'name' => $product->name,
                'sku' => $product->sku,
                'unit' => $product->unit?->abbreviation ?? $product->unit?->name,
                'image_url' => $product->image_url,
                'price' => (float) $product->price,
                'quantity' => $qty,
                'subtotal' => $subtotal,
            ];

            $total += $subtotal;
            $itemCount += $qty;
        }

        $placedAt = now();
        $orderId = $data['id'] ?? (string) Str::uuid();

        try {
            $order = DB::transaction(function () use (
                $store,
                $data,
                $orderItems,
                $total,
                $itemCount,
                $placedAt,
                $orderId,
            ) {
                $order = Order::create([
                    'id' => $orderId,
                    'store_id' => $store->id,
                    'order_number' => $this->numbers->generate($store->id, $placedAt),
                    'status' => 'new',
                    'source' => $data['source'] ?? 'catalog',
                    'buyer_name' => trim($data['buyer_name']),
                    'buyer_phone' => trim($data['buyer_phone']),
                    'notes' => isset($data['notes']) && trim($data['notes']) !== ''
                        ? trim($data['notes'])
                        : null,
                    'subtotal' => round($total),
                    'total' => round($total),
                    'item_count' => $itemCount,
                    'placed_at' => $placedAt,
                ]);

                $order->items()->createMany($orderItems);

                return $order;
            });
        } catch (QueryException $exception) {
            // Dua kiriman bersamaan dengan ID klien sama: yang kalah balapan
            // membaca ulang pesanan yang sudah tersimpan agar tetap idempoten.
            $existing = Order::with('items')->find($orderId);

            if ($existing === null) {
                throw $exception;
            }

            if ($existing->store_id !== $store->id) {
                throw ValidationException::withMessages([
                    'id' => 'ID pesanan sudah digunakan.',
                ]);
            }

            return response()->json([
                'data' => new OrderResource($existing),
                'message' => 'Pesanan sudah diterima.',
            ]);
        }

        $order->load('items');

        return response()->json([
            'data' => new OrderResource($order),
            'message' => 'Pesanan berhasil diterima.',
        ], 201);
    }
}

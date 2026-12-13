<?php

namespace App\Services\Catalog;

use App\Models\Product;
use App\Models\StockMovement;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockService
{
    public const TYPE_SALE = 'sale';

    public const TYPE_RESTOCK = 'restock';

    public const TYPE_ADJUSTMENT = 'adjustment';

    public const TYPE_INITIAL = 'initial';

    public function applyMovement(
        string $storeId,
        string $productId,
        int $quantityChange,
        string $type,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $notes = null,
        ?CarbonInterface $occurredAt = null,
        ?string $userId = null,
        ?string $movementId = null,
    ): StockMovement {
        if ($quantityChange === 0) {
            throw ValidationException::withMessages([
                'quantity' => 'Jumlah perubahan stok tidak boleh 0.',
            ]);
        }

        return DB::transaction(function () use (
            $storeId,
            $productId,
            $quantityChange,
            $type,
            $referenceType,
            $referenceId,
            $notes,
            $occurredAt,
            $userId,
            $movementId,
        ) {
            $product = Product::withTrashed()
                ->where('store_id', $storeId)
                ->whereKey($productId)
                ->lockForUpdate()
                ->first();

            if ($product === null) {
                throw ValidationException::withMessages([
                    'product_id' => 'Produk tidak ditemukan pada toko ini.',
                ]);
            }

            $before = (int) $product->stock;
            $after = $before + $quantityChange;

            if ($after < 0) {
                throw ValidationException::withMessages([
                    'quantity' => 'Stok tidak mencukupi. Sisa stok saat ini '.$before.'.',
                ]);
            }

            $product->stock = $after;
            $product->save();

            return StockMovement::create([
                'id' => $movementId,
                'store_id' => $storeId,
                'product_id' => $product->id,
                'user_id' => $userId,
                'type' => $type,
                'quantity' => $quantityChange,
                'stock_before' => $before,
                'stock_after' => $after,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'notes' => $notes,
                'occurred_at' => $occurredAt ?? now(),
            ]);
        });
    }

    public function recordInitial(Product $product, ?string $userId = null): ?StockMovement
    {
        $stock = (int) $product->stock;

        if ($stock <= 0) {
            return null;
        }

        return StockMovement::create([
            'store_id' => $product->store_id,
            'product_id' => $product->id,
            'user_id' => $userId,
            'type' => self::TYPE_INITIAL,
            'quantity' => $stock,
            'stock_before' => 0,
            'stock_after' => $stock,
            'reference_type' => null,
            'reference_id' => null,
            'notes' => 'Stok awal produk',
            'occurred_at' => now(),
        ]);
    }
}

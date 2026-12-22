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

    public const TYPE_VOID = 'void';

    public function applyMovement(
        string $storeId,
        string $productId,
        float $quantityChange,
        string $type,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $notes = null,
        ?CarbonInterface $occurredAt = null,
        ?int $userId = null,
        ?string $movementId = null,
    ): StockMovement {
        $quantityChange = round($quantityChange, 3);

        if (abs($quantityChange) < 0.0005) {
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

            $before = round((float) $product->stock, 3);
            $after = round($before + $quantityChange, 3);

            if ($after < -0.0005) {
                throw ValidationException::withMessages([
                    'quantity' => 'Stok tidak mencukupi. Sisa stok saat ini '.$before.'.',
                ]);
            }

            $after = max(0.0, $after);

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

    public function recordInitial(Product $product, ?int $userId = null): ?StockMovement
    {
        $stock = round((float) $product->stock, 3);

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

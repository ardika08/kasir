<?php

namespace App\Services\Pricing;

use App\Support\Quantity;
use Illuminate\Validation\ValidationException;

/**
 * Menghitung total transaksi POS beserta diskon per item dan diskon pesanan.
 *
 * Nominal rupiah selalu dibulatkan ke bilangan bulat, sama dengan frontend
 * (src/lib/cart.ts): Math.round(price * qty) dan Math.round(raw discount).
 * Qty pecahan hanya untuk satuan timbang/takar (kg/liter/ons/gram).
 */
class OrderTotalCalculator
{
    public const DISCOUNT_NOMINAL = 'nominal';

    public const DISCOUNT_PERCENT = 'percent';

    /**
     * @param  array<int, array{qty?: mixed, unit?: mixed, unit_price?: mixed, discount?: array{type?: mixed, value?: mixed}|null}>  $items
     * @param  array{type?: mixed, value?: mixed}|null  $orderDiscount
     * @return array{
     *     items: array<int, array{
     *         qty: int,
     *         unit_price: float,
     *         gross_amount: float,
     *         discount_type: string|null,
     *         discount_value: float|null,
     *         discount_amount: float,
     *         subtotal: float
     *     }>,
     *     subtotal: float,
     *     item_discount_total: float,
     *     order_discount_type: string|null,
     *     order_discount_value: float|null,
     *     order_discount_amount: float,
     *     discount_total: float,
     *     total: float
     * }
     *
     * @throws ValidationException
     */
    public function calculate(array $items, ?array $orderDiscount = null): array
    {
        if ($items === []) {
            throw ValidationException::withMessages([
                'items' => 'Transaksi harus memiliki minimal satu item.',
            ]);
        }

        $computedItems = [];
        $subtotal = 0.0;
        $itemDiscountTotal = 0.0;

        foreach ($items as $index => $item) {
            if (! is_array($item)) {
                throw ValidationException::withMessages([
                    "items.{$index}" => 'Data item tidak valid.',
                ]);
            }

            $unit = isset($item['unit']) && is_string($item['unit']) ? $item['unit'] : null;
            $qty = $this->positiveQuantity($item['qty'] ?? null, $unit, "items.{$index}.qty");
            $unitPrice = $this->nonNegativeAmount($item['unit_price'] ?? null, "items.{$index}.unit_price");
            $gross = $this->money($qty * $unitPrice);

            [$discountType, $discountValue, $discountAmount] = $this->resolveDiscount(
                $gross,
                $item['discount'] ?? null,
                "items.{$index}.discount",
            );

            $net = $this->money($gross - $discountAmount);

            $computedItems[] = [
                'qty' => $qty,
                'unit_price' => $unitPrice,
                'gross_amount' => $gross,
                'discount_type' => $discountType,
                'discount_value' => $discountValue,
                'discount_amount' => $discountAmount,
                'subtotal' => $net,
            ];

            $subtotal += $gross;
            $itemDiscountTotal += $discountAmount;
        }

        $subtotal = $this->money($subtotal);
        $itemDiscountTotal = $this->money($itemDiscountTotal);
        $discountableBase = $this->money(max(0, $subtotal - $itemDiscountTotal));

        [$orderDiscountType, $orderDiscountValue, $orderDiscountAmount] = $this->resolveDiscount(
            $discountableBase,
            $orderDiscount,
            'order_discount',
        );

        $discountTotal = $this->money($itemDiscountTotal + $orderDiscountAmount);
        $total = $this->money(max(0, $subtotal - $discountTotal));

        return [
            'items' => $computedItems,
            'subtotal' => $subtotal,
            'item_discount_total' => $itemDiscountTotal,
            'order_discount_type' => $orderDiscountType,
            'order_discount_value' => $orderDiscountValue,
            'order_discount_amount' => $orderDiscountAmount,
            'discount_total' => $discountTotal,
            'total' => $total,
        ];
    }

    /**
     * @return array{0: string|null, 1: float|null, 2: float}
     */
    private function resolveDiscount(float $base, mixed $discount, string $field): array
    {
        if ($discount === null || $discount === []) {
            return [null, null, 0.0];
        }

        if (! is_array($discount)) {
            throw ValidationException::withMessages([
                "{$field}.type" => 'Format diskon tidak valid.',
            ]);
        }

        $type = $discount['type'] ?? null;

        if (! in_array($type, [self::DISCOUNT_NOMINAL, self::DISCOUNT_PERCENT], true)) {
            throw ValidationException::withMessages([
                "{$field}.type" => 'Tipe diskon harus nominal atau percent.',
            ]);
        }

        $rawValue = $discount['value'] ?? null;

        if (! is_numeric($rawValue)) {
            throw ValidationException::withMessages([
                "{$field}.value" => 'Nilai diskon harus berupa angka.',
            ]);
        }

        $value = (float) $rawValue;

        if ($value < 0) {
            throw ValidationException::withMessages([
                "{$field}.value" => 'Nilai diskon tidak boleh negatif.',
            ]);
        }

        if ($type === self::DISCOUNT_PERCENT) {
            if ($value > 100) {
                throw ValidationException::withMessages([
                    "{$field}.value" => 'Persen diskon maksimal 100%.',
                ]);
            }

            $amount = $this->money($base * $value / 100);
        } else {
            if ($value > $base) {
                throw ValidationException::withMessages([
                    "{$field}.value" => 'Diskon melebihi batas harga yang didiskon.',
                ]);
            }

            $amount = $this->money($value);
        }

        return [$type, $value, $this->money(min($amount, $base))];
    }

    private function positiveQuantity(mixed $value, ?string $unit, string $field): float
    {
        $error = Quantity::positiveError($value, $unit);

        if ($error !== null) {
            throw ValidationException::withMessages([
                "{$field}" => $error,
            ]);
        }

        return round((float) $value, 3);
    }

    private function nonNegativeAmount(mixed $value, string $field): float
    {
        if (! is_numeric($value)) {
            throw ValidationException::withMessages([
                "{$field}" => 'Harga satuan harus berupa angka.',
            ]);
        }

        $amount = $this->money((float) $value);

        if ($amount < 0) {
            throw ValidationException::withMessages([
                "{$field}" => 'Harga satuan tidak boleh negatif.',
            ]);
        }

        return $amount;
    }

    /** Rupiah selalu bulat; samakan dengan Math.round di frontend. */
    private function money(float $value): float
    {
        return (float) round($value);
    }
}

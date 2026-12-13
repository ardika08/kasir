<?php

namespace App\Services\Pricing;

use Illuminate\Validation\ValidationException;

/**
 * Menghitung total transaksi POS beserta diskon per item dan diskon pesanan.
 *
 * Semua nominal dikembalikan sebagai float dengan presisi 2 desimal agar
 * konsisten dengan kolom decimal pada tabel transaksi.
 */
class OrderTotalCalculator
{
    public const DISCOUNT_NOMINAL = 'nominal';

    public const DISCOUNT_PERCENT = 'percent';

    /**
     * @param  array<int, array{qty?: mixed, unit_price?: mixed, discount?: array{type?: mixed, value?: mixed}|null}>  $items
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

            $qty = $this->positiveInteger($item['qty'] ?? null, "items.{$index}.qty");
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

    private function positiveInteger(mixed $value, string $field): int
    {
        if (! is_numeric($value)) {
            throw ValidationException::withMessages([
                "{$field}" => 'Jumlah item harus berupa angka.',
            ]);
        }

        $numeric = (float) $value;

        if ($numeric < 1 || floor($numeric) !== $numeric) {
            throw ValidationException::withMessages([
                "{$field}" => 'Jumlah item minimal 1 dan harus bilangan bulat.',
            ]);
        }

        return (int) $numeric;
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

    private function money(float $value): float
    {
        return round($value, 2);
    }
}

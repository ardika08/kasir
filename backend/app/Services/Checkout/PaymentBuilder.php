<?php

namespace App\Services\Checkout;

use Illuminate\Validation\ValidationException;

class PaymentBuilder
{
    /**
     * @param  array<int, array<string, mixed>>  $payments
     * @return array<int, array<string, mixed>>
     *
     * @throws ValidationException
     */
    public function build(array $payments, float $total): array
    {
        $rows = [];
        $paymentTotal = 0.0;
        $seenMethods = [];
        $isSplit = count($payments) > 1;

        foreach ($payments as $index => $payment) {
            $amount = round((float) $payment['amount'], 2);
            $method = $payment['method'];

            // Pembayaran split: tiap metode sekali saja (kembalian tunai jadi
            // tidak ambigu) dan tiap bagian harus bernilai.
            if (in_array($method, $seenMethods, true)) {
                throw ValidationException::withMessages([
                    "payments.{$index}.method" => 'Metode pembayaran yang sama tidak boleh dipakai dua kali dalam satu transaksi.',
                ]);
            }
            $seenMethods[] = $method;

            if ($isSplit && $amount <= 0) {
                throw ValidationException::withMessages([
                    "payments.{$index}.amount" => 'Nominal tiap bagian pembayaran harus lebih dari Rp0.',
                ]);
            }
            $tendered = isset($payment['tendered_amount'])
                ? round((float) $payment['tendered_amount'], 2)
                : null;
            $change = 0.0;

            if ($method === 'cash') {
                $tendered ??= $amount;

                if ($tendered < $amount) {
                    throw ValidationException::withMessages([
                        "payments.{$index}.tendered_amount" => 'Uang tunai yang diterima kurang dari nominal pembayaran.',
                    ]);
                }

                $change = round($tendered - $amount, 2);
            } else {
                $tendered = null;
            }

            $paymentTotal += $amount;

            $rows[] = [
                'method' => $method,
                'amount' => $amount,
                'tendered_amount' => $tendered,
                'change_amount' => $change,
                'reference_number' => $payment['reference_number'] ?? null,
                'notes' => $payment['notes'] ?? null,
                'paid_at' => now(),
            ];
        }

        $paymentTotal = round($paymentTotal, 2);

        if (abs($paymentTotal - $total) > 0.001) {
            throw ValidationException::withMessages([
                'payments' => 'Total pembayaran harus sama dengan total transaksi.',
            ]);
        }

        return $rows;
    }

    /**
     * @param  array<int, array<string, mixed>>  $paymentRows
     */
    public function total(array $paymentRows): float
    {
        return round(array_sum(array_column($paymentRows, 'amount')), 2);
    }

    /**
     * @param  array<int, array<string, mixed>>  $paymentRows
     */
    public function changeTotal(array $paymentRows): float
    {
        return round(array_sum(array_column($paymentRows, 'change_amount')), 2);
    }
}

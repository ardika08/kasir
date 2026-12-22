<?php

namespace App\Services\Reports;

use App\Models\ReportDailySummary;
use App\Models\ReportProductSummary;
use App\Models\Store;
use App\Support\Quantity;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class ReportAggregationService
{
    /**
     * Bangun ulang agregasi laporan harian & produk untuk rentang tanggal.
     *
     * Tanggal `from`/`to` adalah tanggal lokal toko (zona waktu toko), sama
     * seperti filter Riwayat. Idempotent: agregasi lama pada rentang yang sama
     * dihapus lalu dihitung ulang dari tabel transaksi.
     */
    public function rebuild(string $storeId, CarbonInterface $from, CarbonInterface $to): void
    {
        $dateFrom = $this->dateString($from);
        $dateTo = $this->dateString($to);

        if ($dateFrom > $dateTo) {
            return;
        }

        $timezone = $this->storeTimezone($storeId);
        $fromLocal = CarbonImmutable::createFromFormat('!Y-m-d', $dateFrom, $timezone)->startOfDay();
        $toLocal = CarbonImmutable::createFromFormat('!Y-m-d', $dateTo, $timezone)->endOfDay();
        $utcStart = $fromLocal->utc()->toDateTimeString();
        $utcEnd = $toLocal->utc()->toDateTimeString();

        DB::transaction(function () use ($storeId, $dateFrom, $dateTo, $utcStart, $utcEnd, $timezone) {
            ReportDailySummary::query()
                ->where('store_id', $storeId)
                ->whereBetween('summary_date', [$dateFrom, $dateTo])
                ->delete();

            ReportProductSummary::query()
                ->where('store_id', $storeId)
                ->whereBetween('summary_date', [$dateFrom, $dateTo])
                ->delete();

            $dailyRows = $this->buildDailyRows($storeId, $utcStart, $utcEnd, $timezone);
            $productRows = $this->buildProductRows($storeId, $utcStart, $utcEnd, $timezone);

            if ($dailyRows !== []) {
                ReportDailySummary::insert($dailyRows);
            }

            if ($productRows !== []) {
                ReportProductSummary::insert($productRows);
            }
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function periodSummary(string $storeId, CarbonInterface $from, CarbonInterface $to): array
    {
        $rows = $this->dailyRows($storeId, $from, $to);

        $methodTotals = [
            'cash' => 0.0,
            'qris' => 0.0,
            'transfer' => 0.0,
            'card' => 0.0,
        ];

        foreach ($rows as $row) {
            $methodTotals['cash'] += (float) $row->cash_total;
            $methodTotals['qris'] += (float) $row->qris_total;
            $methodTotals['transfer'] += (float) $row->transfer_total;
            $methodTotals['card'] += (float) $row->card_total;
        }

        return [
            'from' => $this->dateString($from),
            'to' => $this->dateString($to),
            'transactions_count' => (int) $rows->sum('transactions_count'),
            'items_sold' => Quantity::number($rows->sum('items_sold')),
            'subtotal' => $this->money($rows->sum(fn ($row) => (float) $row->subtotal)),
            'discount_total' => $this->money($rows->sum(fn ($row) => (float) $row->discount_total)),
            'total' => $this->money($rows->sum(fn ($row) => (float) $row->total)),
            'cash_in' => $this->money($rows->sum(fn ($row) => (float) $row->cash_in)),
            'by_method' => array_map(fn ($value) => $this->money($value), $methodTotals),
        ];
    }

    /**
     * @return Collection<int, array{date: string, transactions_count: int, total: float}>
     */
    public function dailyTrend(string $storeId, CarbonInterface $from, CarbonInterface $to): Collection
    {
        return $this->dailyRows($storeId, $from, $to)
            ->map(fn (ReportDailySummary $row) => [
                'date' => $row->summary_date->toDateString(),
                'transactions_count' => (int) $row->transactions_count,
                'total' => $this->money((float) $row->total),
            ])
            ->values();
    }

    /**
     * @return Collection<int, array{period: string, transactions_count: int, total: float}>
     */
    public function monthlyTrend(string $storeId, CarbonInterface $from, CarbonInterface $to): Collection
    {
        return $this->dailyRows($storeId, $from, $to)
            ->groupBy(fn (ReportDailySummary $row) => $row->summary_date->format('Y-m'))
            ->map(fn (Collection $rows, string $period) => [
                'period' => $period,
                'transactions_count' => (int) $rows->sum('transactions_count'),
                'total' => $this->money($rows->sum(fn ($row) => (float) $row->total)),
            ])
            ->sortBy('period')
            ->values();
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function topProducts(
        string $storeId,
        CarbonInterface $from,
        CarbonInterface $to,
        int $limit = 10,
        string $sort = 'qty',
    ): Collection {
        return $this->sortedProducts($storeId, $from, $to, $sort)
            ->take($limit)
            ->values();
    }

    /**
     * Total seluruh produk pada periode (bukan hanya yang masuk daftar teratas).
     *
     * @return array{count: int, gross_sales: float, net_sales: float}
     */
    public function productTotals(
        string $storeId,
        CarbonInterface $from,
        CarbonInterface $to,
    ): array {
        $products = $this->aggregateProducts($storeId, $from, $to);

        return [
            'count' => $products->count(),
            'gross_sales' => $this->money((float) $products->sum('gross_sales')),
            'net_sales' => $this->money((float) $products->sum('net_sales')),
        ];
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    private function sortedProducts(
        string $storeId,
        CarbonInterface $from,
        CarbonInterface $to,
        string $sort,
    ): Collection {
        $products = $this->aggregateProducts($storeId, $from, $to);

        if ($sort === 'net_sales') {
            return $products
                ->sort(function (array $a, array $b) {
                    return [$b['net_sales'], $b['qty_sold'], $a['product_name']]
                        <=> [$a['net_sales'], $a['qty_sold'], $b['product_name']];
                })
                ->values();
        }

        return $products->sortByDesc('qty_sold')->values();
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    private function aggregateProducts(
        string $storeId,
        CarbonInterface $from,
        CarbonInterface $to,
    ): Collection {
        $rows = ReportProductSummary::query()
            ->where('store_id', $storeId)
            ->whereBetween('summary_date', [$this->dateString($from), $this->dateString($to)])
            ->get();

        return $rows
            ->groupBy(
                fn (ReportProductSummary $row) => ($row->product_id ?? 'name:'.$row->product_name)
                    .'|'.($row->unit_name ?? ''),
            )
            ->map(function (Collection $group) {
                $first = $group->first();

                return [
                    'product_id' => $first->product_id,
                    'product_name' => $first->product_name,
                    'sku' => $first->sku,
                    'unit_name' => $first->unit_name,
                    'qty_sold' => Quantity::number($group->sum('qty_sold')),
                    'gross_sales' => $this->money($group->sum(fn ($row) => (float) $row->gross_sales)),
                    'discount_total' => $this->money($group->sum(fn ($row) => (float) $row->discount_total)),
                    'net_sales' => $this->money($group->sum(fn ($row) => (float) $row->net_sales)),
                ];
            })
            ->values();
    }

    /**
     * @return Collection<int, ReportDailySummary>
     */
    private function dailyRows(string $storeId, CarbonInterface $from, CarbonInterface $to): Collection
    {
        return ReportDailySummary::query()
            ->where('store_id', $storeId)
            ->whereBetween('summary_date', [$this->dateString($from), $this->dateString($to)])
            ->orderBy('summary_date')
            ->get();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function buildDailyRows(
        string $storeId,
        string $utcStart,
        string $utcEnd,
        string $timezone,
    ): array {
        $transactions = DB::table('transactions')
            ->where('store_id', $storeId)
            ->whereNull('deleted_at')
            ->where('status', 'completed')
            ->where('is_sample', false)
            ->whereBetween('occurred_at', [$utcStart, $utcEnd])
            ->select(['occurred_at', 'subtotal', 'discount_total', 'total', 'paid_total'])
            ->get();

        $daily = [];

        foreach ($transactions as $transaction) {
            $date = $this->localDate($transaction->occurred_at, $timezone);

            if ($date === null) {
                continue;
            }

            if (! isset($daily[$date])) {
                $daily[$date] = [
                    'transactions_count' => 0,
                    'items_sold' => 0.0,
                    'subtotal' => 0.0,
                    'discount_total' => 0.0,
                    'total' => 0.0,
                    'cash_in' => 0.0,
                    'cash_total' => 0.0,
                    'qris_total' => 0.0,
                    'transfer_total' => 0.0,
                    'card_total' => 0.0,
                ];
            }

            $daily[$date]['transactions_count'] += 1;
            $daily[$date]['subtotal'] += (float) $transaction->subtotal;
            $daily[$date]['discount_total'] += (float) $transaction->discount_total;
            $daily[$date]['total'] += (float) $transaction->total;
            $daily[$date]['cash_in'] += (float) $transaction->paid_total;
        }

        $itemRows = DB::table('transaction_items')
            ->join('transactions', 'transactions.id', '=', 'transaction_items.transaction_id')
            ->where('transactions.store_id', $storeId)
            ->whereNull('transactions.deleted_at')
            ->where('transactions.status', 'completed')
            ->where('transactions.is_sample', false)
            ->whereBetween('transactions.occurred_at', [$utcStart, $utcEnd])
            ->select(['transactions.occurred_at', 'transaction_items.qty'])
            ->get();

        foreach ($itemRows as $item) {
            $date = $this->localDate($item->occurred_at, $timezone);

            if ($date === null || ! isset($daily[$date])) {
                continue;
            }

            $daily[$date]['items_sold'] += (float) $item->qty;
        }

        $methodColumns = [
            'cash' => 'cash_total',
            'qris' => 'qris_total',
            'transfer' => 'transfer_total',
            'card' => 'card_total',
        ];

        $paymentRows = DB::table('payments')
            ->join('transactions', 'transactions.id', '=', 'payments.transaction_id')
            ->where('transactions.store_id', $storeId)
            ->whereNull('transactions.deleted_at')
            ->where('transactions.status', 'completed')
            ->where('transactions.is_sample', false)
            ->whereBetween('transactions.occurred_at', [$utcStart, $utcEnd])
            ->select(['transactions.occurred_at', 'payments.method', 'payments.amount'])
            ->get();

        foreach ($paymentRows as $payment) {
            $date = $this->localDate($payment->occurred_at, $timezone);
            $column = $methodColumns[$payment->method] ?? null;

            if ($date === null || $column === null || ! isset($daily[$date])) {
                continue;
            }

            $daily[$date][$column] += (float) $payment->amount;
        }

        ksort($daily);

        $now = now();

        $rows = [];
        foreach ($daily as $date => $values) {
            $rows[] = [
                'id' => (string) Str::uuid(),
                'store_id' => $storeId,
                'summary_date' => $date,
                'transactions_count' => (int) $values['transactions_count'],
                'items_sold' => round($values['items_sold'], 3),
                'subtotal' => $this->money($values['subtotal']),
                'discount_total' => $this->money($values['discount_total']),
                'total' => $this->money($values['total']),
                'cash_in' => $this->money($values['cash_in']),
                'cash_total' => $this->money($values['cash_total']),
                'qris_total' => $this->money($values['qris_total']),
                'transfer_total' => $this->money($values['transfer_total']),
                'card_total' => $this->money($values['card_total']),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        return $rows;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function buildProductRows(
        string $storeId,
        string $utcStart,
        string $utcEnd,
        string $timezone,
    ): array {
        $rows = DB::table('transaction_items')
            ->join('transactions', 'transactions.id', '=', 'transaction_items.transaction_id')
            ->leftJoin('products', 'products.id', '=', 'transaction_items.product_id')
            ->leftJoin('units', 'units.id', '=', 'products.unit_id')
            ->where('transactions.store_id', $storeId)
            ->whereNull('transactions.deleted_at')
            ->where('transactions.status', 'completed')
            ->where('transactions.is_sample', false)
            ->whereBetween('transactions.occurred_at', [$utcStart, $utcEnd])
            ->select([
                'transactions.occurred_at',
                'transaction_items.product_id',
                'transaction_items.product_name',
                'transaction_items.sku',
                'transaction_items.unit_name',
                'units.abbreviation as master_unit_name',
                'transaction_items.qty',
                'transaction_items.gross_amount',
                'transaction_items.discount_amount',
                'transaction_items.subtotal',
            ])
            ->get();

        $grouped = [];

        foreach ($rows as $row) {
            $date = $this->localDate($row->occurred_at, $timezone);

            if ($date === null) {
                continue;
            }

            $productId = $row->product_id !== null ? (string) $row->product_id : null;
            $unitName = $row->master_unit_name ?? $row->unit_name;
            $key = $date.'|'.($productId ?? 'name:'.$row->product_name).'|'.($unitName ?? '');

            if (! isset($grouped[$key])) {
                $grouped[$key] = [
                    'summary_date' => $date,
                    'product_id' => $productId,
                    'product_name' => $row->product_name,
                    'sku' => $row->sku,
                    'unit_name' => $unitName,
                    'qty_sold' => 0.0,
                    'gross_sales' => 0.0,
                    'discount_total' => 0.0,
                    'net_sales' => 0.0,
                ];
            } else {
                if ($grouped[$key]['sku'] === null && $row->sku !== null) {
                    $grouped[$key]['sku'] = $row->sku;
                }
                if ($grouped[$key]['unit_name'] === null && $unitName !== null) {
                    $grouped[$key]['unit_name'] = $unitName;
                }
            }

            $grouped[$key]['qty_sold'] += (float) $row->qty;
            $grouped[$key]['gross_sales'] += (float) $row->gross_amount;
            $grouped[$key]['discount_total'] += (float) $row->discount_amount;
            $grouped[$key]['net_sales'] += (float) $row->subtotal;
        }

        ksort($grouped);

        $now = now();

        return array_map(fn (array $row) => [
            'id' => (string) Str::uuid(),
            'store_id' => $storeId,
            'product_id' => $row['product_id'],
            'summary_date' => $row['summary_date'],
            'product_name' => $row['product_name'],
            'sku' => $row['sku'],
            'unit_name' => $row['unit_name'],
            'qty_sold' => round($row['qty_sold'], 3),
            'gross_sales' => $this->money($row['gross_sales']),
            'discount_total' => $this->money($row['discount_total']),
            'net_sales' => $this->money($row['net_sales']),
            'created_at' => $now,
            'updated_at' => $now,
        ], array_values($grouped));
    }

    private function storeTimezone(string $storeId): string
    {
        $timezone = Store::query()->whereKey($storeId)->value('timezone');
        $fallback = (string) config('app.timezone', 'UTC');

        if (is_string($timezone) && $timezone !== '' && in_array($timezone, timezone_identifiers_list(), true)) {
            return $timezone;
        }

        return $fallback;
    }

    private function localDate(?string $value, string $timezone): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            return CarbonImmutable::parse($value, 'UTC')
                ->setTimezone($timezone)
                ->toDateString();
        } catch (Throwable) {
            return null;
        }
    }

    private function dateString(CarbonInterface $date): string
    {
        return CarbonImmutable::parse($date)->toDateString();
    }

    private function money(float $value): float
    {
        return round($value, 2);
    }
}

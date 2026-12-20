<?php

namespace App\Services\Reports;

use App\Models\ReportDailySummary;
use App\Models\ReportProductSummary;
use App\Support\Quantity;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ReportAggregationService
{
    /**
     * Bangun ulang agregasi laporan harian & produk untuk rentang tanggal.
     *
     * Idempotent: agregasi lama pada rentang yang sama dihapus lalu dihitung ulang.
     */
    public function rebuild(string $storeId, CarbonInterface $from, CarbonInterface $to): void
    {
        $fromDate = CarbonImmutable::parse($from)->startOfDay();
        $toDate = CarbonImmutable::parse($to)->endOfDay();

        if ($fromDate->greaterThan($toDate)) {
            return;
        }

        DB::transaction(function () use ($storeId, $fromDate, $toDate) {
            $dateFrom = $fromDate->toDateString();
            $dateTo = $toDate->toDateString();

            ReportDailySummary::query()
                ->where('store_id', $storeId)
                ->whereBetween('summary_date', [$dateFrom, $dateTo])
                ->delete();

            ReportProductSummary::query()
                ->where('store_id', $storeId)
                ->whereBetween('summary_date', [$dateFrom, $dateTo])
                ->delete();

            $dailyRows = $this->buildDailyRows($storeId, $fromDate, $toDate);
            $productRows = $this->buildProductRows($storeId, $fromDate, $toDate);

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
    ): Collection {
        $rows = ReportProductSummary::query()
            ->where('store_id', $storeId)
            ->whereBetween('summary_date', [$this->dateString($from), $this->dateString($to)])
            ->get();

        return $rows
            ->groupBy(fn (ReportProductSummary $row) => $row->product_id ?? 'name:'.$row->product_name)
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
            ->sortByDesc('qty_sold')
            ->take($limit)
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
    private function buildDailyRows(string $storeId, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $baseRows = DB::table('transactions')
            ->where('store_id', $storeId)
            ->where('status', 'completed')
            ->where('is_sample', false)
            ->whereBetween('occurred_at', [$from->toDateTimeString(), $to->toDateTimeString()])
            ->selectRaw(
                'DATE(occurred_at) as summary_date, COUNT(*) as transactions_count, '
                .'COALESCE(SUM(subtotal), 0) as subtotal, '
                .'COALESCE(SUM(discount_total), 0) as discount_total, '
                .'COALESCE(SUM(total), 0) as total, '
                .'COALESCE(SUM(paid_total), 0) as cash_in',
            )
            ->groupByRaw('DATE(occurred_at)')
            ->get();

        $itemsByDate = DB::table('transaction_items')
            ->join('transactions', 'transactions.id', '=', 'transaction_items.transaction_id')
            ->where('transactions.store_id', $storeId)
            ->where('transactions.status', 'completed')
            ->where('transactions.is_sample', false)
            ->whereBetween('transactions.occurred_at', [$from->toDateTimeString(), $to->toDateTimeString()])
            ->selectRaw('DATE(transactions.occurred_at) as summary_date, COALESCE(SUM(transaction_items.qty), 0) as items_sold')
            ->groupByRaw('DATE(transactions.occurred_at)')
            ->pluck('items_sold', 'summary_date');

        $paymentRows = DB::table('payments')
            ->join('transactions', 'transactions.id', '=', 'payments.transaction_id')
            ->where('transactions.store_id', $storeId)
            ->where('transactions.status', 'completed')
            ->where('transactions.is_sample', false)
            ->whereBetween('transactions.occurred_at', [$from->toDateTimeString(), $to->toDateTimeString()])
            ->selectRaw('DATE(transactions.occurred_at) as summary_date, payments.method, COALESCE(SUM(payments.amount), 0) as amount')
            ->groupByRaw('DATE(transactions.occurred_at), payments.method')
            ->get();

        $methodTotals = [];
        foreach ($paymentRows as $payment) {
            $methodTotals[$payment->summary_date][$payment->method] = (float) $payment->amount;
        }

        $now = now();

        return $baseRows->map(function ($row) use ($itemsByDate, $methodTotals, $storeId, $now) {
            $methods = $methodTotals[$row->summary_date] ?? [];

            return [
                'id' => (string) Str::uuid(),
                'store_id' => $storeId,
                'summary_date' => $row->summary_date,
                'transactions_count' => (int) $row->transactions_count,
                'items_sold' => round((float) ($itemsByDate[$row->summary_date] ?? 0), 3),
                'subtotal' => $this->money((float) $row->subtotal),
                'discount_total' => $this->money((float) $row->discount_total),
                'total' => $this->money((float) $row->total),
                'cash_in' => $this->money((float) $row->cash_in),
                'cash_total' => $this->money($methods['cash'] ?? 0),
                'qris_total' => $this->money($methods['qris'] ?? 0),
                'transfer_total' => $this->money($methods['transfer'] ?? 0),
                'card_total' => $this->money($methods['card'] ?? 0),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        })->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function buildProductRows(string $storeId, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $rows = DB::table('transaction_items')
            ->join('transactions', 'transactions.id', '=', 'transaction_items.transaction_id')
            ->where('transactions.store_id', $storeId)
            ->where('transactions.status', 'completed')
            ->where('transactions.is_sample', false)
            ->whereBetween('transactions.occurred_at', [$from->toDateTimeString(), $to->toDateTimeString()])
            ->selectRaw(
                'DATE(transactions.occurred_at) as summary_date, '
                .'transaction_items.product_id, '
                .'MAX(transaction_items.product_name) as product_name, '
                .'MAX(transaction_items.sku) as sku, '
                .'MAX(transaction_items.unit_name) as unit_name, '
                .'COALESCE(SUM(transaction_items.qty), 0) as qty_sold, '
                .'COALESCE(SUM(transaction_items.gross_amount), 0) as gross_sales, '
                .'COALESCE(SUM(transaction_items.discount_amount), 0) as discount_total, '
                .'COALESCE(SUM(transaction_items.subtotal), 0) as net_sales',
            )
            ->groupByRaw('DATE(transactions.occurred_at), transaction_items.product_id')
            ->get();

        $now = now();

        return $rows->map(fn ($row) => [
            'id' => (string) Str::uuid(),
            'store_id' => $storeId,
            'product_id' => $row->product_id,
            'summary_date' => $row->summary_date,
            'product_name' => $row->product_name,
            'sku' => $row->sku,
            'unit_name' => $row->unit_name,
            'qty_sold' => round((float) $row->qty_sold, 3),
            'gross_sales' => $this->money((float) $row->gross_sales),
            'discount_total' => $this->money((float) $row->discount_total),
            'net_sales' => $this->money((float) $row->net_sales),
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();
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

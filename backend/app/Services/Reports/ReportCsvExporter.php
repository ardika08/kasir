<?php

namespace App\Services\Reports;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

class ReportCsvExporter
{
    /**
     * @param  array<string, mixed>  $summary
     * @param  Collection<int, array<string, mixed>>  $dailyTrend
     * @param  Collection<int, array<string, mixed>>  $monthlyTrend
     * @param  Collection<int, array<string, mixed>>  $topProducts
     * @param  array{count?: int, gross_sales?: float, net_sales?: float}  $productTotals
     */
    public function build(
        array $summary,
        Collection $dailyTrend,
        Collection $monthlyTrend,
        Collection $topProducts,
        string $generatedAt,
        array $productTotals = [],
    ): string {
        $lines = [
            $this->row(['Laporan Penjualan KasirFlow']),
            $this->row(['Periode', $summary['from'].' s.d. '.$summary['to']]),
            $this->row(['Dibuat', $generatedAt]),
            '',
            $this->row(['Ringkasan']),
            $this->row(['Metrik', 'Nilai']),
            $this->row(['Transaksi', $summary['transactions_count']]),
            $this->row(['Item Terjual', $summary['items_sold']]),
            $this->row(['Subtotal', $this->amount($summary['subtotal'])]),
            $this->row(['Diskon', $this->amount($summary['discount_total'])]),
            $this->row(['Omzet', $this->amount($summary['total'])]),
            $this->row([
                'Rata-rata per Transaksi',
                $summary['transactions_count'] > 0
                    ? $this->amount($summary['total'] / $summary['transactions_count'])
                    : '-',
            ]),
            $this->row(['Uang Masuk', $this->amount($summary['cash_in'])]),
            '',
            $this->row(['Pembayaran per Metode']),
            $this->row(['Metode', 'Nominal']),
            $this->row(['Tunai', $this->amount($summary['by_method']['cash'])]),
            $this->row(['QRIS', $this->amount($summary['by_method']['qris'])]),
            $this->row(['Transfer', $this->amount($summary['by_method']['transfer'])]),
            $this->row(['Kartu', $this->amount($summary['by_method']['card'])]),
            '',
            $this->row(['Tren Harian']),
            $this->row(['Tanggal', 'Transaksi', 'Omzet']),
        ];

        foreach ($dailyTrend as $point) {
            $lines[] = $this->row([
                $point['date'],
                $point['transactions_count'],
                $this->amount($point['total']),
            ]);
        }

        $weeklyTrend = $this->weeklyTrend($summary, $dailyTrend);

        if ($weeklyTrend !== []) {
            $lines[] = '';
            $lines[] = $this->row(['Tren Mingguan']);
            $lines[] = $this->row(['Dari', 'Sampai', 'Omzet']);

            foreach ($weeklyTrend as $point) {
                $lines[] = $this->row([
                    $point['start'],
                    $point['end'],
                    $this->amount($point['total']),
                ]);
            }
        }

        $lines[] = '';
        $lines[] = $this->row(['Tren Bulanan']);
        $lines[] = $this->row(['Periode', 'Transaksi', 'Omzet']);

        foreach ($monthlyTrend as $point) {
            $lines[] = $this->row([
                $point['period'],
                $point['transactions_count'],
                $this->amount($point['total']),
            ]);
        }

        $lines[] = '';
        $lines[] = $this->row(['Produk Terlaris']);
        $lines[] = $this->row([
            'Peringkat',
            'Produk',
            'Jumlah Terjual',
            'Satuan',
            'Nilai Produk Terjual (sebelum diskon pesanan)',
        ]);

        foreach ($topProducts->values() as $index => $product) {
            $lines[] = $this->row([
                $index + 1,
                $product['product_name'],
                $product['qty_sold'],
                $product['unit_name'] ?? '',
                $this->amount($product['net_sales']),
            ]);
        }

        if ($productTotals !== []) {
            $totalCount = (int) ($productTotals['count'] ?? $topProducts->count());
            $shownCount = $topProducts->count();
            $lines[] = $this->row([
                '',
                $totalCount > $shownCount
                    ? "Total {$totalCount} produk ({$shownCount} teratas ditampilkan)"
                    : "Total {$totalCount} produk",
                '',
                '',
                $this->amount((float) ($productTotals['net_sales'] ?? 0)),
            ]);
        }

        $lines[] = '';
        $lines[] = $this->row(['Catatan', 'Data contoh tidak dihitung dalam laporan ini.']);

        return "\u{FEFF}".implode("\r\n", $lines)."\r\n";
    }

    /**
     * Bucket 7 hari sejak awal periode; hanya untuk rentang >= 14 hari.
     *
     * @param  array<string, mixed>  $summary
     * @param  Collection<int, array<string, mixed>>  $dailyTrend
     * @return array<int, array{start: string, end: string, total: float}>
     */
    private function weeklyTrend(array $summary, Collection $dailyTrend): array
    {
        $start = CarbonImmutable::parse((string) $summary['from'])->startOfDay();
        $end = CarbonImmutable::parse((string) $summary['to'])->startOfDay();
        $days = (int) $start->diffInDays($end) + 1;

        if ($days < 14) {
            return [];
        }

        $totalsByDate = [];
        foreach ($dailyTrend as $point) {
            $totalsByDate[$point['date']] = (float) $point['total'];
        }

        $buckets = [];
        for ($offset = 0; $offset < $days; $offset += 7) {
            $span = min(7, $days - $offset);
            $bucketStart = $start->addDays($offset);
            $bucketEnd = $start->addDays($offset + $span - 1);
            $total = 0.0;

            for ($day = 0; $day < $span; $day++) {
                $date = $start->addDays($offset + $day)->toDateString();
                $total += $totalsByDate[$date] ?? 0.0;
            }

            $buckets[] = [
                'start' => $bucketStart->toDateString(),
                'end' => $bucketEnd->toDateString(),
                'total' => $total,
            ];
        }

        return $buckets;
    }

    /**
     * @param  array<int, string|int|float>  $cells
     */
    private function row(array $cells): string
    {
        return implode(',', array_map(fn ($cell) => $this->cell($cell), $cells));
    }

    private function cell(string|int|float $value): string
    {
        $text = (string) $value;

        // Cegah CSV/formula injection: sel teks berawalan pemicu formula diberi apostrof.
        if (
            is_string($value)
            && preg_match('/^[=+\-@\t\r]/', $text) === 1
            && preg_match('/^-?\d+(?:\.\d+)?$/', $text) !== 1
        ) {
            $text = "'".$text;
        }

        if (preg_match('/[",\r\n;]/', $text) === 1) {
            return '"'.str_replace('"', '""', $text).'"';
        }

        return $text;
    }

    private function amount(float|int $value): string
    {
        $value = (float) $value;

        if (fmod($value, 1.0) === 0.0) {
            return (string) (int) $value;
        }

        return number_format($value, 2, '.', '');
    }
}

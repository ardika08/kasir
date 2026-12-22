<?php

namespace App\Services\Reports;

use Illuminate\Support\Collection;

class ReportCsvExporter
{
    /**
     * @param  array<string, mixed>  $summary
     * @param  Collection<int, array<string, mixed>>  $dailyTrend
     * @param  Collection<int, array<string, mixed>>  $monthlyTrend
     * @param  Collection<int, array<string, mixed>>  $topProducts
     */
    public function build(
        array $summary,
        Collection $dailyTrend,
        Collection $monthlyTrend,
        Collection $topProducts,
        string $generatedAt,
    ): string {
        $lines = [
            $this->row(['Laporan Penjualan KasirPro']),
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

        $lines[] = '';
        $lines[] = $this->row(['Catatan', 'Data contoh tidak dihitung dalam laporan ini.']);

        return "\u{FEFF}".implode("\r\n", $lines)."\r\n";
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

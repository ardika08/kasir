import type { ReportPeriodData } from "./reports-api";
import type { DateRange } from "./date-range";

export type ReportExportPayload = {
  range: DateRange;
  generatedAt: string;
  data: ReportPeriodData;
};

function csvCell(value: string | number): string {
  const text = String(value);

  if (/[",\r\n;]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function csvRow(cells: (string | number)[]): string {
  return cells.map(csvCell).join(",");
}

function amount(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2);
}

function quantity(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Number(value.toFixed(3)));
}

/**
 * Cadangan ekspor offline: meniru format CSV backend (/api/reports/export)
 * dari angka yang sedang tampil di layar (termasuk antrean lokal).
 */
export function buildReportCsv(payload: ReportExportPayload): string {
  const { data } = payload;
  const summary = data.summary;
  const products = [...data.topProducts].sort((a, b) => b.qty - a.qty);

  const generatedAt = new Date(payload.generatedAt);
  const generatedLabel = Number.isNaN(generatedAt.getTime())
    ? payload.generatedAt
    : generatedAt.toISOString().replace(/\.\d{3}Z$/, "+00:00");

  const lines: string[] = [
    csvRow(["Laporan Penjualan KasirPro"]),
    csvRow(["Periode", `${summary.from} s.d. ${summary.to}`]),
    csvRow(["Dibuat", generatedLabel]),
    "",
    csvRow(["Ringkasan"]),
    csvRow(["Metrik", "Nilai"]),
    csvRow(["Transaksi", summary.transactionsCount]),
    csvRow(["Item Terjual", quantity(summary.itemsSold)]),
    csvRow(["Subtotal", amount(summary.subtotal)]),
    csvRow(["Diskon", amount(summary.discountTotal)]),
    csvRow(["Omzet", amount(summary.total)]),
    csvRow([
      "Rata-rata per Transaksi",
      summary.transactionsCount > 0 ? amount(summary.total / summary.transactionsCount) : "-",
    ]),
    csvRow(["Uang Masuk", amount(summary.cashIn)]),
    "",
    csvRow(["Pembayaran per Metode"]),
    csvRow(["Metode", "Nominal"]),
    csvRow(["Tunai", amount(summary.byMethod.cash)]),
    csvRow(["QRIS", amount(summary.byMethod.qris)]),
    csvRow(["Transfer", amount(summary.byMethod.transfer)]),
    csvRow(["Kartu", amount(summary.byMethod.card)]),
    "",
    csvRow(["Tren Harian"]),
    csvRow(["Tanggal", "Transaksi", "Omzet"]),
    ...[...data.dailyTrend]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((point) => csvRow([point.date, point.transactionsCount, amount(point.total)])),
    "",
    csvRow(["Tren Bulanan"]),
    csvRow(["Periode", "Transaksi", "Omzet"]),
    ...[...data.monthlyTrend]
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((point) => csvRow([point.period, point.transactionsCount, amount(point.total)])),
    "",
    csvRow(["Produk Terlaris"]),
    csvRow([
      "Peringkat",
      "Produk",
      "Jumlah Terjual",
      "Satuan",
      "Nilai Produk Terjual (sebelum diskon pesanan)",
    ]),
    ...products.map((product, index) =>
      csvRow([
        index + 1,
        product.name,
        quantity(product.qty),
        product.unit ?? "",
        amount(product.netSales),
      ]),
    ),
    "",
    csvRow([
      "Catatan",
      data.localCount > 0
        ? `Termasuk ${data.localCount} transaksi belum terkirim. Data contoh tidak dihitung dalam laporan ini.`
        : "Data contoh tidak dihitung dalam laporan ini.",
    ]),
  ];

  return `${lines.join("\r\n")}\r\n`;
}

export function createReportFilename(range: DateRange): string {
  const suffix = range.start === range.end ? range.start : `${range.start}_${range.end}`;
  return `kasirpro-laporan-${suffix}.csv`;
}

export function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([`\uFEFF${content}`], {
    type: "text/csv;charset=utf-8;",
  });

  if (blob.size === 0) {
    throw new Error("Berkas laporan kosong");
  }

  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

import type { ReportSummary, TopProduct, TrendPoint } from "../data/reports";
import type { DateRange } from "./date-range";
import { formatRangeLabel } from "./date-range";

export type ReportExportPayload = {
  range: DateRange;
  generatedAt: string;
  summary: ReportSummary;
  daily: TrendPoint[];
  monthly: TrendPoint[];
  products: TopProduct[];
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

export function buildReportCsv(payload: ReportExportPayload): string {
  const lines: string[] = [
    csvRow(["Laporan Penjualan KasirPro"]),
    csvRow(["Periode", formatRangeLabel(payload.range)]),
    csvRow(["Dibuat", payload.generatedAt]),
    "",
    csvRow(["Ringkasan"]),
    csvRow(["Metrik", "Nilai"]),
    csvRow(["Transaksi", payload.summary.transactions]),
    csvRow(["Omzet", payload.summary.revenue]),
    csvRow(["Uang Masuk", payload.summary.cashIn]),
    "",
    csvRow(["Tren Harian"]),
    csvRow(["Tanggal", "Omzet"]),
    ...payload.daily.map((point) => csvRow([point.fullLabel, point.value])),
    "",
    csvRow(["Tren Bulanan"]),
    csvRow(["Periode", "Omzet"]),
    ...payload.monthly.map((point) => csvRow([point.fullLabel, point.value])),
    "",
    csvRow(["Produk Terlaris"]),
    csvRow(["Peringkat", "Produk", "Jumlah Terjual", "Satuan", "Omzet"]),
    ...[...payload.products]
      .sort((a, b) => b.qty - a.qty)
      .map((product, index) =>
        csvRow([index + 1, product.name, product.qty, product.unit, product.revenue]),
      ),
    "",
    csvRow(["Catatan", "Angka pada laporan ini memakai data tiruan."]),
  ];

  return lines.join("\r\n");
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

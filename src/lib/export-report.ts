import { rangeDayCount, shiftISODate, type DateRange } from "./date-range";
import { WEEKLY_MODE_MIN_DAYS, type ReportPeriodData } from "./reports-api";

export type ReportExportPayload = {
  range: DateRange;
  generatedAt: string;
  data: ReportPeriodData;
};

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const PURE_NUMBER = /^-?\d+(?:\.\d+)?$/;

function csvCell(value: string | number): string {
  let text = String(value);

  // Cegah CSV/formula injection: sel teks berpemicu formula diberi apostrof.
  if (typeof value === "string" && FORMULA_TRIGGER.test(text) && !PURE_NUMBER.test(text)) {
    text = `'${text}`;
  }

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
function weeklyTrendRows(
  range: DateRange,
  dailyTrend: ReportPeriodData["dailyTrend"],
): Array<[string, string, number]> {
  const days = rangeDayCount(range);
  if (days < WEEKLY_MODE_MIN_DAYS) return [];

  const totalsByDate = new Map(dailyTrend.map((point) => [point.date, point.total]));
  const buckets: Array<[string, string, number]> = [];

  for (let offset = 0; offset < days; offset += 7) {
    const span = Math.min(7, days - offset);
    const start = shiftISODate(range.start, offset);
    const end = shiftISODate(range.start, offset + span - 1);
    let total = 0;
    for (let day = 0; day < span; day += 1) {
      total += totalsByDate.get(shiftISODate(start, day)) ?? 0;
    }
    buckets.push([start, end, total]);
  }

  return buckets;
}

export function buildReportCsv(payload: ReportExportPayload): string {
  const { data } = payload;
  const summary = data.summary;
  const products = [...data.topProducts].sort(
    (a, b) =>
      b.netSales - a.netSales || b.qty - a.qty || a.name.localeCompare(b.name),
  );
  const weeklyTrend = weeklyTrendRows(
    { preset: "custom", start: summary.from, end: summary.to },
    data.dailyTrend,
  );

  const generatedAt = new Date(payload.generatedAt);
  const generatedLabel = Number.isNaN(generatedAt.getTime())
    ? payload.generatedAt
    : generatedAt.toISOString().replace(/\.\d{3}Z$/, "+00:00");

  const lines: string[] = [
    csvRow(["Laporan Penjualan KasirFlow"]),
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
    ...(weeklyTrend.length > 0
      ? [
          "",
          csvRow(["Tren Mingguan"]),
          csvRow(["Dari", "Sampai", "Omzet"]),
          ...weeklyTrend.map(([start, end, total]) => csvRow([start, end, amount(total)])),
        ]
      : []),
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
    csvRow([
      "",
      data.topProductsTotalCount > products.length
        ? `Total ${data.topProductsTotalCount} produk (${products.length} teratas ditampilkan)`
        : `Total ${data.topProductsTotalCount} produk`,
      "",
      "",
      amount(data.topProductsNetSales),
    ]),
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
  return `kasirflow-laporan-${suffix}.csv`;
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

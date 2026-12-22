import { formatRangeLabel, type DateRange } from "../../lib/date-range";
import { formatNumber, formatRupiah } from "../../lib/format";
import type { PaymentMethodTotals, ReportSummaryData } from "../../lib/reports-api";

type TodaySummaryProps = {
  range: DateRange;
  summary: ReportSummaryData | null;
  loading: boolean;
  hasError?: boolean;
};

function summaryTitle(range: DateRange): string {
  if (range.preset === "today") return "Ringkasan Hari Ini";
  if (range.preset === "7d") return "Ringkasan 7 Hari Terakhir";
  if (range.preset === "month") return "Ringkasan Bulan Ini";
  return "Ringkasan Periode";
}

const methodRows: { key: keyof PaymentMethodTotals; label: string }[] = [
  { key: "cash", label: "Tunai" },
  { key: "qris", label: "QRIS" },
  { key: "transfer", label: "Transfer" },
  { key: "card", label: "Kartu" },
];

export default function TodaySummary({
  range,
  summary,
  loading,
  hasError = false,
}: TodaySummaryProps) {
  const initialLoading = loading && !summary;
  const hasTransactions = (summary?.transactionsCount ?? 0) > 0;
  const average = hasTransactions && summary ? summary.total / summary.transactionsCount : null;
  const unavailable = !summary && !loading;

  const valueOr = (formatted: string) => (initialLoading ? "…" : unavailable ? "—" : formatted);
  const helperBase = initialLoading
    ? "memuat data…"
    : hasError
      ? "laporan gagal dimuat"
      : null;

  const cards = [
    {
      key: "transactions",
      label: "Transaksi",
      value: valueOr(formatNumber(summary?.transactionsCount ?? 0)),
      helper: helperBase ?? "transaksi selesai",
      figure: false,
    },
    {
      key: "revenue",
      label: "Omzet",
      value: valueOr(formatRupiah(summary?.total ?? 0)),
      helper: helperBase ?? "total belanja setelah diskon",
      figure: true,
    },
    {
      key: "average",
      label: "Rata-rata per transaksi",
      value: initialLoading
        ? "…"
        : unavailable || average === null
          ? "—"
          : formatRupiah(average),
      helper: helperBase ?? (average === null ? "belum ada transaksi" : "omzet ÷ transaksi selesai"),
      figure: false,
    },
  ];

  const hasSummary = summary !== null && !initialLoading && !unavailable;

  return (
    <section aria-label={summaryTitle(range)} className="border-y border-line pb-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pt-3">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-muted">{summaryTitle(range)}</h2>
          <p className="text-[13px] text-muted">{formatRangeLabel(range)}</p>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 md:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.key}
            className={[
              "relative min-w-0 px-3 pb-3 pt-0.5",
              card.figure && "order-first col-span-2 md:order-none md:col-span-1",
              card.key === "transactions" && "border-t border-line md:border-t-0",
              card.key === "average" && "border-t border-line md:border-t-0 md:border-l",
              card.figure && "md:border-l",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <p className="truncate text-[12px] font-bold text-muted">{card.label}</p>

            <p
              className={[
                "mt-1 truncate text-[22px] font-bold leading-tight tabular",
                card.figure ? "text-brand" : "text-foreground",
              ].join(" ")}
            >
              {/* Garis dua hanya memeluk angkanya, bukan selebar kolom. */}
              {card.figure ? <span className="garis-dua inline-block">{card.value}</span> : card.value}
            </p>

            <p className="mt-1 text-[13px] leading-snug text-muted">{card.helper}</p>
          </div>
        ))}
      </div>

      {hasSummary && summary && (
        <p className="mt-1 border-t border-line px-3 pt-2 text-[13px] leading-relaxed text-muted">
          Item terjual{" "}
          <span className="font-semibold tabular text-foreground">
            {formatNumber(summary.itemsSold, 3)}
          </span>{" "}
          · Subtotal{" "}
          <span className="font-semibold tabular text-foreground">
            {formatRupiah(summary.subtotal)}
          </span>{" "}
          · Diskon{" "}
          <span className="font-semibold tabular text-foreground">
            {formatRupiah(summary.discountTotal)}
          </span>
        </p>
      )}

      <div className="mt-3 border-t border-line px-3 pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h3 className="text-[14px] font-bold">Uang masuk per metode</h3>
          <p className="text-[13px] text-muted">
            Total uang masuk{" "}
            <span className="font-semibold tabular text-foreground">
              {summary ? valueOr(formatRupiah(summary.cashIn)) : unavailable ? "—" : "…"}
            </span>
          </p>
        </div>

        <dl className="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
          {methodRows.map((row) => (
            <div
              key={row.key}
              className="flex min-w-0 items-baseline justify-between gap-2 border-t border-line py-1.5"
            >
              <dt className="text-[13px] text-muted">{row.label}</dt>
              <dd className="truncate text-[15px] font-semibold tabular">
                {summary ? valueOr(formatRupiah(summary.byMethod[row.key])) : unavailable ? "—" : "…"}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          Uang masuk = jumlah pembayaran diterima, termasuk pembayaran split. Laporan hanya
          menghitung transaksi selesai; data contoh tidak dihitung.
        </p>
      </div>
    </section>
  );
}

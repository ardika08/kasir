import { formatRangeLabel, type DateRange } from "../../lib/date-range";
import { formatDateTime, formatNumber, formatRupiah } from "../../lib/format";
import type { ReportSummaryData } from "../../lib/reports-api";

type TodaySummaryProps = {
  range: DateRange;
  summary: ReportSummaryData | null;
  loading: boolean;
  hasError?: boolean;
  source?: "server" | "cache" | null;
  savedAt?: string | null;
};

function summaryTitle(range: DateRange): string {
  if (range.preset === "today") return "Ringkasan Hari Ini";
  if (range.preset === "7d") return "Ringkasan 7 Hari Terakhir";
  if (range.preset === "month") return "Ringkasan Bulan Ini";
  return "Ringkasan Periode";
}

export default function TodaySummary({
  range,
  summary,
  loading,
  hasError = false,
  source = null,
  savedAt = null,
}: TodaySummaryProps) {
  const initialLoading = loading && !summary;
  const hasTransactions = (summary?.transactionsCount ?? 0) > 0;
  const average = hasTransactions && summary ? summary.total / summary.transactionsCount : null;
  const unavailable = !summary && !loading;

  const cards = [
    {
      key: "transactions",
      label: "Transaksi",
      value: initialLoading
        ? "…"
        : unavailable
          ? "—"
          : formatNumber(summary?.transactionsCount ?? 0),
      helper: initialLoading
        ? "memuat data…"
        : hasError
          ? "laporan gagal dimuat"
          : "transaksi selesai",
      figure: false,
    },
    {
      key: "revenue",
      label: "Omzet",
      value: initialLoading
        ? "…"
        : unavailable
          ? "—"
          : formatRupiah(summary?.total ?? 0),
      helper: initialLoading
        ? "memuat data…"
        : hasError
          ? "laporan gagal dimuat"
          : "total setelah diskon",
      figure: true,
    },
    {
      key: "average",
      label: "Rata-rata per transaksi",
      value: initialLoading ? "…" : unavailable || average === null ? "—" : formatRupiah(average),
      helper: initialLoading
        ? "memuat data…"
        : hasError
          ? "laporan gagal dimuat"
          : average === null
            ? "belum ada transaksi"
            : "omzet ÷ transaksi selesai",
      figure: false,
    },
  ];

  return (
    <section aria-label={summaryTitle(range)} className="border-y border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pt-3">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-muted">{summaryTitle(range)}</h2>
          <p className="text-[12px] text-muted">{formatRangeLabel(range)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {source === "cache" && savedAt && (
            <span className="text-[12px] text-muted">
              Tersimpan {formatDateTime(savedAt)}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const rowBreak = card.figure; // omzet pindah baris sendiri di layar kecil
          return (
            <div
              key={card.key}
              className={[
                "relative min-w-0 px-3 pb-3 pt-0.5",
                rowBreak && "col-span-2 xl:col-span-1",
                card.key === "transactions" && "border-t border-line xl:border-t-0",
                card.key === "average" && "border-t border-line xl:border-t-0 xl:border-l",
                card.figure && "border-t border-line xl:border-t-0",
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

              <p className="mt-1 truncate text-[12px] text-muted">
                {card.helper}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

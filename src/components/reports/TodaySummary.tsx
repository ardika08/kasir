import type { useTodaySummary } from "../../hooks/useTodaySummary";
import { formatDateTime, formatNumber, formatRupiah } from "../../lib/format";

type TodaySummaryData = ReturnType<typeof useTodaySummary>;

type TodaySummaryProps = {
  summary: TodaySummaryData;
};

export default function TodaySummary({ summary }: TodaySummaryProps) {
  const loading = summary.loading && !summary.hasData;

  const cards = [
    {
      key: "transactions",
      label: "Transaksi",
      value: loading ? "…" : formatNumber(summary.transactions),
      helper: "transaksi hari ini",
      figure: false,
    },
    {
      key: "revenue",
      label: "Omzet",
      value: loading ? "…" : formatRupiah(summary.hasData ? summary.revenue : 0),
      helper: "total penjualan",
      figure: true,
    },
    {
      key: "cashIn",
      label: "Uang Masuk",
      value: loading ? "…" : formatRupiah(summary.hasData ? summary.cashIn : 0),
      helper: "pembayaran diterima",
      figure: false,
    },
  ];

  return (
    <section aria-label="Ringkasan hari ini" className="border-y border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pt-3">
        <h2 className="text-[13px] font-semibold text-muted">Ringkasan Hari Ini</h2>
        <div className="flex flex-wrap items-center gap-2">
          {summary.source === "cache" && summary.savedAt && (
            <span className="text-[12px] text-muted">
              Tersimpan {formatDateTime(summary.savedAt)}
            </span>
          )}
          {summary.localCount > 0 && (
            <span className="text-[12px] font-semibold text-warning">
              +{formatNumber(summary.localCount)} transaksi belum terkirim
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
                card.key === "cashIn" && "border-l border-t border-line xl:border-t-0",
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
                {loading ? "memuat data…" : card.helper}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

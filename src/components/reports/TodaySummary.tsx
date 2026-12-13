import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  ReceiptText,
  RefreshCw,
  Wallet,
} from "lucide-react";
import type { useTodaySummary } from "../../hooks/useTodaySummary";
import { formatNumber, formatRupiah } from "../../lib/format";

type TodaySummaryData = ReturnType<typeof useTodaySummary>;

type TodaySummaryProps = {
  summary: TodaySummaryData;
};

export default function TodaySummary({ summary }: TodaySummaryProps) {
  const cards = [
    {
      key: "transactions",
      label: "Total Transaksi",
      value: summary.hasData ? formatNumber(summary.transactions) : "0",
      delta: summary.transactionsDelta,
      icon: ReceiptText,
      helper: "transaksi hari ini",
    },
    {
      key: "revenue",
      label: "Omzet",
      value: formatRupiah(summary.hasData ? summary.revenue : 0),
      delta: summary.revenueDelta,
      icon: Wallet,
      helper: "total penjualan",
    },
    {
      key: "cashIn",
      label: "Uang Masuk",
      value: formatRupiah(summary.hasData ? summary.cashIn : 0),
      delta: summary.cashInDelta,
      icon: ArrowDownToLine,
      helper: "pembayaran diterima",
    },
  ];

  return (
    <section aria-label="Ringkasan hari ini" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
          Ringkasan Hari Ini
        </h2>
        <div className="flex items-center gap-2">
          {summary.localCount > 0 && (
            <span className="rounded-full bg-success-soft px-2 py-0.5 text-[12px] font-semibold text-success">
              +{formatNumber(summary.localCount)} transaksi baru
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[12px] text-muted">
            <RefreshCw className="size-3" />
            Diperbarui otomatis
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card, index) => {
          const Icon = card.icon;

          return (
            <div
              key={card.key}
              className={[
                "rounded-2xl border border-line bg-surface p-4 card-shadow",
                index === 2 ? "sm:col-span-2 xl:col-span-1" : "",
              ].join(" ")}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="pt-0.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                  {card.label}
                </p>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                  <Icon className="size-[17px]" strokeWidth={1.9} />
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <p className="text-[26px] font-semibold leading-tight tracking-tight tabular md:text-[30px]">
                  {card.value}
                </p>
                {summary.hasData && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-success-soft px-1.5 py-0.5 text-[12px] font-semibold text-success">
                    <ArrowUpRight className="size-2.5" strokeWidth={2.5} />
                    {card.delta.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
                  </span>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 text-[12px] text-muted">
                <span className="truncate">
                  {summary.hasData ? `${card.helper} · dari kemarin` : "Belum ada transaksi hari ini"}
                </span>
                <ArrowRight className="size-3.5 shrink-0 text-muted/70" />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import TransactionFilters, {
  type StatusFilter,
} from "../components/transactions/TransactionFilters";
import PaymentMethodLabel from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import { mockTransactions, type MockTransaction } from "../data/transactions";
import {
  formatDateTime,
  formatNumber,
  formatRupiah,
  getInitials,
} from "../lib/format";
import {
  createTransactionPeriod,
  isTransactionInPeriod,
  type TransactionPeriod,
} from "../lib/transaction-period";

function itemCount(transaction: MockTransaction): number {
  return transaction.items.reduce((total, item) => total + item.qty, 0);
}

function EntryAvatar({ name }: { name: string | null }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-bold text-brand">
      <span>{(name ? getInitials(name) : "U").slice(0, 2)}</span>
    </span>
  );
}

export default function RiwayatPage() {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<TransactionPeriod>(() =>
    createTransactionPeriod("all"),
  );

  const keyword = query.trim().toLowerCase();

  const baseFiltered = useMemo(
    () =>
      mockTransactions.filter((transaction) => {
        if (!isTransactionInPeriod(transaction.occurredAt, period)) return false;
        if (keyword === "") return true;

        return (
          transaction.number.toLowerCase().includes(keyword) ||
          (transaction.customerName ?? "").toLowerCase().includes(keyword) ||
          transaction.cashierName.toLowerCase().includes(keyword)
        );
      }),
    [keyword, period],
  );

  const counts = useMemo<Record<StatusFilter, number>>(() => {
    const result: Record<StatusFilter, number> = {
      all: baseFiltered.length,
      completed: 0,
      open: 0,
      voided: 0,
    };

    baseFiltered.forEach((transaction) => {
      result[transaction.status] += 1;
    });

    return result;
  }, [baseFiltered]);

  const filtered = useMemo(
    () =>
      baseFiltered
        .filter((transaction) => status === "all" || transaction.status === status)
        .sort(
          (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
        ),
    [baseFiltered, status],
  );

  const hasActiveFilters =
    status !== "all" || keyword !== "" || period.preset !== "all";

  const resetFilters = () => {
    setStatus("all");
    setQuery("");
    setPeriod(createTransactionPeriod("all"));
  };

  const completed = mockTransactions.filter((transaction) => transaction.status === "completed");
  const revenue = completed.reduce((total, transaction) => total + transaction.total, 0);
  const openCount = mockTransactions.filter((transaction) => transaction.status === "open").length;
  const voidedTotal = mockTransactions
    .filter((transaction) => transaction.status === "voided")
    .reduce((total, transaction) => total + transaction.total, 0);

  const stats = [
    {
      key: "total",
      label: "Total Transaksi",
      value: formatNumber(mockTransactions.length),
      helper: "semua status",
      figure: false,
    },
    {
      key: "revenue",
      label: "Omzet",
      value: formatRupiah(revenue),
      helper: "dari transaksi selesai",
      figure: true,
    },
    {
      key: "open",
      label: "Open Bill",
      value: formatNumber(openCount),
      helper: "belum dibayar",
      figure: false,
    },
    {
      key: "voided",
      label: "Dibatalkan",
      value: formatRupiah(voidedTotal),
      helper: "tidak dihitung omzet",
      figure: false,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">Riwayat Transaksi</h1>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">
            Semua penjualan tersimpan rapi dan bisa ditelusuri kapan saja.
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
        >
          <Plus className="size-[18px]" strokeWidth={2.4} aria-hidden />
          Transaksi Baru
        </Link>
      </div>

      <TransactionFilters
        status={status}
        counts={counts}
        onStatusChange={setStatus}
        query={query}
        onQueryChange={setQuery}
        period={period}
        onPeriodChange={setPeriod}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      <section
        aria-label="Ringkasan transaksi"
        className="grid grid-cols-2 border border-line bg-surface lg:grid-cols-4"
      >
        {stats.map((stat, index) => (
          <div
            key={stat.key}
            className={[
              "px-4 py-3.5 lg:px-5",
              index > 0 ? "border-l border-line" : "",
              index === 2 ? "border-l-0 lg:border-l" : "",
            ].join(" ")}
          >
            <p className="text-[12px] font-bold text-muted">{stat.label}</p>
            <p
              className={[
                "mt-1 truncate text-[18px] font-bold leading-tight tabular",
                stat.figure ? "text-brand" : "text-foreground",
              ].join(" ")}
            >
              {stat.value}
            </p>
            <p className="mt-0.5 truncate text-[13px] text-muted">{stat.helper}</p>
          </div>
        ))}
      </section>

      <section
        aria-label="Daftar transaksi"
        className="border border-line bg-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[16px] font-bold leading-tight">Daftar Transaksi</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {formatNumber(filtered.length)} dari{" "}
              {formatNumber(mockTransactions.length)} transaksi
            </p>
          </div>
          <span className="text-[13px] font-medium text-muted">Terbaru</span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[16px] font-semibold">
              {hasActiveFilters ? "Tidak ada transaksi yang cocok" : "Belum ada transaksi"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {hasActiveFilters
                ? "Coba ubah kata kunci, periode, atau status. Klik Reset untuk melihat semua transaksi."
                : "Transaksi akan muncul di sini setelah penjualan pertama dicatat."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex h-11 items-center rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                Reset filter
              </button>
            ) : (
              <Link
                to="/"
                className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
              >
                <Plus className="size-[18px]" strokeWidth={2.4} aria-hidden />
                Catat Transaksi
              </Link>
            )}
          </div>
        ) : (
          <>
            <ul className="hidden divide-y divide-line md:block">
              {filtered.map((transaction) => (
                <li key={transaction.id}>
                  <Link
                    to={`/riwayat/${transaction.id}`}
                    className="group grid min-h-[44px] grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_72px_108px_112px_120px_28px] items-center gap-2 px-4 py-2.5 transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <EntryAvatar name={transaction.customerName} />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold tabular text-brand">
                          {transaction.number}
                        </span>
                        <span className="block text-[13px] text-muted">
                          {formatDateTime(transaction.occurredAt)}
                        </span>
                      </span>
                    </span>

                    <span className="min-w-0 truncate text-[15px] font-medium">
                      {transaction.customerName ?? "Umum"}
                    </span>

                    <span className="text-[13px] text-muted tabular">
                      {formatNumber(itemCount(transaction))} item
                    </span>

                    <span className="text-[13px] text-muted">
                      <PaymentMethodLabel method={transaction.payments[0]?.method ?? null} />
                    </span>

                    <span>
                      <StatusBadge status={transaction.status} />
                    </span>

                    <span
                      className={[
                        "text-right text-[15px] font-bold tabular",
                        transaction.status === "voided"
                          ? "text-muted line-through"
                          : "text-foreground",
                      ].join(" ")}
                    >
                      {formatRupiah(transaction.total)}
                    </span>

                    <ChevronRight
                      className="size-4 text-muted/60 transition-colors group-hover:text-foreground"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>

            <ul className="divide-y divide-line md:hidden">
              {filtered.map((transaction) => (
                <li key={transaction.id}>
                  <Link
                    to={`/riwayat/${transaction.id}`}
                    className="block min-h-[44px] px-4 py-3 text-left transition-colors active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold tabular text-brand">
                          {transaction.number}
                        </p>
                        <p className="mt-0.5 text-[13px] text-muted">
                          {formatDateTime(transaction.occurredAt)}
                        </p>
                      </div>
                      <StatusBadge status={transaction.status} />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <EntryAvatar name={transaction.customerName} />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-medium">
                            {transaction.customerName ?? "Umum"}
                          </p>
                          <p className="mt-0.5 flex items-center gap-2 text-[13px] text-muted">
                            <span className="tabular">
                              {formatNumber(itemCount(transaction))} item
                            </span>
                            <span className="size-1.5 rounded-full bg-line" aria-hidden />
                            <PaymentMethodLabel
                              method={transaction.payments[0]?.method ?? null}
                            />
                          </p>
                        </div>
                      </div>

                      <span
                        className={[
                          "shrink-0 text-[16px] font-bold tabular",
                          transaction.status === "voided"
                            ? "text-muted line-through"
                            : "text-foreground",
                        ].join(" ")}
                      >
                        {formatRupiah(transaction.total)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[13px] text-muted">
          <span>
            Menampilkan {formatNumber(filtered.length)} dari{" "}
            {formatNumber(mockTransactions.length)} transaksi
          </span>
          <span>Riwayat tersimpan di perangkat</span>
        </div>
      </section>
    </div>
  );
}

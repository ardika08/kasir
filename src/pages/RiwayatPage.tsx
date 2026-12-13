import { useMemo, useState } from "react";
import {
  ArrowDownWideNarrow,
  ChevronRight,
  Clock3,
  Plus,
  ReceiptText,
  UserRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import TransactionFilters, {
  type StatusFilter,
} from "../components/transactions/TransactionFilters";
import PaymentMethodLabel from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import { mockTransactions, type MockTransaction } from "../data/transactions";
import { formatDateTime, formatNumber, formatRupiah, getInitials } from "../lib/format";
import {
  createTransactionPeriod,
  isTransactionInPeriod,
  type TransactionPeriod,
} from "../lib/transaction-period";

function itemCount(transaction: MockTransaction): number {
  return transaction.items.reduce((total, item) => total + item.qty, 0);
}

export default function RiwayatPage() {
  const navigate = useNavigate();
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

  const stats = [
    {
      key: "total",
      label: "Total Transaksi",
      value: formatNumber(mockTransactions.length),
      helper: "semua status",
      icon: ReceiptText,
      iconClass: "bg-brand-soft text-brand",
    },
    {
      key: "revenue",
      label: "Omzet",
      value: formatRupiah(revenue),
      helper: "dari transaksi selesai",
      icon: Wallet,
      iconClass: "bg-success-soft text-success",
    },
    {
      key: "open",
      label: "Open Bill",
      value: formatNumber(mockTransactions.filter((transaction) => transaction.status === "open").length),
      helper: "belum dibayar",
      icon: Clock3,
      iconClass: "bg-warning-soft text-warning",
    },
    {
      key: "voided",
      label: "Dibatalkan",
      value: formatNumber(mockTransactions.filter((transaction) => transaction.status === "voided").length),
      helper: "tidak dihitung omzet",
      icon: XCircle,
      iconClass: "bg-danger-soft text-danger",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
            Riwayat Transaksi
          </h1>
          <p className="mt-0.5 text-[12px] text-muted md:text-[13px]">
            Semua penjualan tersimpan rapi dan bisa ditelusuri kapan saja.
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
        >
          <Plus className="size-4" strokeWidth={2.2} />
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
        className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.key}
              className="rounded-2xl border border-line bg-surface p-3.5 card-shadow lg:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="pt-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted lg:text-[10.5px]">
                  {stat.label}
                </p>
                <span
                  className={[
                    "grid size-8 shrink-0 place-items-center rounded-lg lg:size-9",
                    stat.iconClass,
                  ].join(" ")}
                >
                  <Icon className="size-4 lg:size-[17px]" strokeWidth={1.9} />
                </span>
              </div>
              <p className="mt-2 truncate text-[21px] font-semibold leading-tight tracking-tight tabular lg:text-[27px]">
                {stat.value}
              </p>
              <p className="mt-1 truncate text-[10.5px] text-muted lg:text-[11px]">
                {stat.helper}
              </p>
            </div>
          );
        })}
      </section>

      <section
        aria-label="Daftar transaksi"
        className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
          <div>
            <h2 className="text-[13.5px] font-semibold">Daftar Transaksi</h2>
            <p className="text-[11px] text-muted">
              {filtered.length} dari {mockTransactions.length} transaksi
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-muted px-2.5 py-1 text-[11px] font-medium text-muted">
            <ArrowDownWideNarrow className="size-3.5" />
            Terbaru
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
              <ReceiptText className="size-6" />
            </span>
            <p className="mt-3 text-[13px] font-medium">
              {hasActiveFilters ? "Tidak ada transaksi yang cocok" : "Belum ada transaksi"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
              {hasActiveFilters
                ? "Coba ubah kata kunci, periode, atau status. Klik Reset untuk melihat semua transaksi."
                : "Transaksi akan muncul di sini setelah penjualan pertama dicatat."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-line bg-surface-muted/60 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5 font-semibold">Transaksi</th>
                    <th className="px-3 py-2.5 font-semibold">Pelanggan</th>
                    <th className="px-3 py-2.5 font-semibold">Item</th>
                    <th className="px-3 py-2.5 font-semibold">Metode</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                    <th className="w-8 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((transaction) => (
                    <tr
                      key={transaction.id}
                      onClick={() => navigate(`/riwayat/${transaction.id}`)}
                      className="cursor-pointer transition-colors hover:bg-surface-muted/50"
                    >
                      <td className="px-4 py-3">
                        <Link
                          to={`/riwayat/${transaction.id}`}
                          onClick={(event) => event.stopPropagation()}
                          className="inline-block text-[12.5px] font-semibold text-brand tabular hover:underline"
                        >
                          {transaction.number}
                        </Link>
                        <p className="mt-0.5 text-[10.5px] text-muted">
                          {formatDateTime(transaction.occurredAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-[10px] font-semibold text-brand">
                            {transaction.customerName ? (
                              getInitials(transaction.customerName)
                            ) : (
                              <UserRound className="size-3.5" />
                            )}
                          </span>
                          <span className="text-[12px] font-medium">
                            {transaction.customerName ?? "Umum"}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[11.5px] text-muted">
                        {formatNumber(itemCount(transaction))} item
                      </td>
                      <td className="px-3 py-3">
                        <PaymentMethodLabel method={transaction.payments[0]?.method ?? null} />
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={transaction.status} />
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span
                          className={[
                            "text-[12.5px] font-semibold tabular",
                            transaction.status === "voided"
                              ? "text-muted line-through"
                              : "text-foreground",
                          ].join(" ")}
                        >
                          {formatRupiah(transaction.total)}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <ChevronRight className="size-4 text-muted/60" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line md:hidden">
              {filtered.map((transaction) => (
                <li key={transaction.id}>
                  <Link
                    to={`/riwayat/${transaction.id}`}
                    className="block px-4 py-3.5 transition-colors active:bg-surface-muted/60"
                  >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-semibold text-brand tabular">
                        {transaction.number}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-muted">
                        {formatDateTime(transaction.occurredAt)}
                      </p>
                    </div>
                    <StatusBadge status={transaction.status} />
                  </div>

                  <div className="mt-3 flex items-end justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-[10px] font-semibold text-brand">
                        {transaction.customerName ? (
                          getInitials(transaction.customerName)
                        ) : (
                          <UserRound className="size-3.5" />
                        )}
                      </span>
                      <div>
                        <p className="text-[12px] font-medium">
                          {transaction.customerName ?? "Umum"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted">
                          <span>{formatNumber(itemCount(transaction))} item</span>
                          <span className="size-1 rounded-full bg-line" />
                          <PaymentMethodLabel method={transaction.payments[0]?.method ?? null} />
                        </div>
                      </div>
                    </div>

                    <span
                      className={[
                        "shrink-0 text-[13px] font-semibold tabular",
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[10.5px] text-muted">
          <span>
            Menampilkan {filtered.length} dari {mockTransactions.length} transaksi
          </span>
          <span>Riwayat tersimpan di perangkat</span>
        </div>
      </section>
    </div>
  );
}

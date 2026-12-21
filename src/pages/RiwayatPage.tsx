import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Plus, WifiOff } from "lucide-react";
import { Link } from "react-router-dom";
import TransactionFilters, {
  type StatusFilter,
} from "../components/transactions/TransactionFilters";
import PaymentMethodLabel from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import SyncStatusBadge from "../components/transactions/SyncStatusBadge";
import { useSyncQueue } from "../hooks/useSyncQueue";
import {
  formatDateTime,
  formatNumber,
  formatRupiah,
  getInitials,
} from "../lib/format";
import { subscribeSyncQueue } from "../lib/sync-queue";
import {
  createTransactionPeriod,
  isTransactionInPeriod,
  type TransactionPeriod,
} from "../lib/transaction-period";
import {
  describeTransactionError,
  fetchTransactions,
  loadLocalQueueSummaries,
  loadTransactionsCache,
  mergeTransactionsCache,
  type TransactionStatusCounts,
  type TransactionSummary,
  type TransactionsListMeta,
} from "../lib/transactions-api";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

type RemoteList = {
  key: string;
  items: TransactionSummary[];
  meta: TransactionsListMeta | null;
  page: number;
};

function matchesKeyword(transaction: TransactionSummary, keyword: string): boolean {
  if (keyword === "") return true;

  return (
    transaction.number.toLowerCase().includes(keyword) ||
    (transaction.customerName ?? "").toLowerCase().includes(keyword) ||
    (transaction.cashierName ?? "").toLowerCase().includes(keyword)
  );
}

function sortNewest(items: TransactionSummary[]): TransactionSummary[] {
  return [...items].sort((a, b) => {
    const timeA = new Date(a.occurredAt).getTime();
    const timeB = new Date(b.occurredAt).getTime();
    return (Number.isNaN(timeB) ? 0 : timeB) - (Number.isNaN(timeA) ? 0 : timeA);
  });
}

function EntryAvatar({ name }: { name: string | null }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-bold text-brand">
      <span>{(name ? getInitials(name) : "U").slice(0, 2)}</span>
    </span>
  );
}

function TransactionBadge({ transaction }: { transaction: TransactionSummary }) {
  if (transaction.syncState !== "synced") {
    return <SyncStatusBadge state={transaction.syncState} />;
  }

  return <StatusBadge status={transaction.status} />;
}

export default function RiwayatPage() {
  const { items: queueItems } = useSyncQueue();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [period, setPeriod] = useState<TransactionPeriod>(() =>
    createTransactionPeriod("all"),
  );
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [remote, setRemote] = useState<RemoteList>({
    key: "",
    items: [],
    meta: null,
    page: 1,
  });
  const requestSeq = useRef(0);

  const fromParam = period.preset === "all" ? undefined : period.start || undefined;
  const toParam = period.preset === "all" ? undefined : period.end || undefined;
  const requestQueryKey = useMemo(
    () => JSON.stringify([status, debouncedQuery, period.preset, period.start, period.end]),
    [status, debouncedQuery, period],
  );

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedQuery(query.trim()),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const bump = () => setRefreshTick((tick) => tick + 1);
    window.addEventListener("online", bump);
    const unsubscribe = subscribeSyncQueue(bump);

    return () => {
      window.removeEventListener("online", bump);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadingMore(false);

    fetchTransactions({
      q: debouncedQuery || undefined,
      status,
      from: fromParam,
      to: toParam,
      page: 1,
      perPage: PAGE_SIZE,
    })
      .then((result) => {
        if (seq !== requestSeq.current) return;
        mergeTransactionsCache(result.items);
        setRemote({
          key: requestQueryKey,
          items: result.items,
          meta: result.meta,
          page: 1,
        });
        setFetchError(null);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (seq !== requestSeq.current) return;
        setFetchError(describeTransactionError(error));
        setLoading(false);
      });
  }, [requestQueryKey, refreshTick, status, debouncedQuery, fromParam, toParam]);

  const serverAligned = remote.key === requestQueryKey && remote.meta !== null;
  const liveKeyword = query.trim().toLowerCase();

  const localAll = useMemo(() => loadLocalQueueSummaries(queueItems), [queueItems]);
  const localBase = useMemo(
    () =>
      sortNewest(
        localAll.filter(
          (transaction) =>
            matchesKeyword(transaction, liveKeyword) &&
            isTransactionInPeriod(transaction.occurredAt, period),
        ),
      ),
    [localAll, liveKeyword, period],
  );
  const localFiltered = useMemo(
    () =>
      localBase.filter(
        (transaction) => status === "all" || transaction.status === status,
      ),
    [localBase, status],
  );

  const cachedBase = useMemo(() => {
    if (serverAligned) return [];

    return loadTransactionsCache().items.filter(
      (transaction) =>
        matchesKeyword(transaction, liveKeyword) &&
        isTransactionInPeriod(transaction.occurredAt, period),
    );
  }, [serverAligned, liveKeyword, period, refreshTick]);

  const cachedFiltered = useMemo(
    () =>
      sortNewest(
        cachedBase.filter(
          (transaction) => status === "all" || transaction.status === status,
        ),
      ),
    [cachedBase, status],
  );

  const cachedCount = useMemo(() => {
    void fetchError;
    return loadTransactionsCache().items.length;
  }, [fetchError, serverAligned, refreshTick]);

  const displayedServer = serverAligned ? remote.items : cachedFiltered;
  const localIds = useMemo(
    () => new Set(localFiltered.map((transaction) => transaction.id)),
    [localFiltered],
  );
  const visibleItems = useMemo(
    () => [
      ...localFiltered,
      ...displayedServer.filter((transaction) => !localIds.has(transaction.id)),
    ],
    [localFiltered, displayedServer, localIds],
  );

  const baseCounts = useMemo<TransactionStatusCounts>(() => {
    if (serverAligned && remote.meta) return remote.meta.statusCounts;

    const result: TransactionStatusCounts = {
      all: cachedBase.length,
      completed: 0,
      open: 0,
      voided: 0,
    };
    cachedBase.forEach((transaction) => {
      result[transaction.status] += 1;
    });
    return result;
  }, [serverAligned, remote.meta, cachedBase]);

  const counts: Record<StatusFilter, number> = {
    all: baseCounts.all + localBase.length,
    completed: baseCounts.completed + localBase.length,
    open: baseCounts.open,
    voided: baseCounts.voided,
  };

  const statsBase = useMemo(() => {
    if (serverAligned && remote.meta) {
      return remote.meta.summary;
    }

    let completedRevenue = 0;
    let openCount = 0;
    let voidedTotal = 0;

    cachedBase.forEach((transaction) => {
      if (transaction.status === "completed") {
        completedRevenue += transaction.total;
      } else if (transaction.status === "open") {
        openCount += 1;
      } else {
        voidedTotal += transaction.total;
      }
    });

    return {
      total: cachedBase.length,
      completedRevenue,
      openCount,
      voidedTotal,
    };
  }, [serverAligned, remote.meta, cachedBase]);

  const localRevenue = localBase.reduce(
    (total, transaction) => total + transaction.total,
    0,
  );

  const stats = [
    {
      key: "total",
      label: "Total Transaksi",
      value: formatNumber(statsBase.total + localBase.length),
      helper: "semua status",
      figure: false,
    },
    {
      key: "revenue",
      label: "Omzet",
      value: formatRupiah(statsBase.completedRevenue + localRevenue),
      helper: "dari transaksi selesai",
      figure: true,
    },
    {
      key: "open",
      label: "Open Bill",
      value: formatNumber(statsBase.openCount),
      helper: "belum dibayar",
      figure: false,
    },
    {
      key: "voided",
      label: "Dibatalkan",
      value: formatRupiah(statsBase.voidedTotal),
      helper: "tidak dihitung omzet",
      figure: false,
    },
  ];

  const hasActiveFilters =
    status !== "all" || liveKeyword !== "" || period.preset !== "all";
  const noStoredData = cachedCount === 0 && localAll.length === 0;
  const showLoadingPanel = loading && visibleItems.length === 0 && !fetchError;
  const showErrorPanel = !loading && fetchError !== null && noStoredData;
  const showOfflineBanner = fetchError !== null && !noStoredData;
  const hasMore =
    serverAligned &&
    !fetchError &&
    remote.meta !== null &&
    remote.page < remote.meta.lastPage;
  const totalCount =
    serverAligned && remote.meta
      ? remote.meta.total + localFiltered.length
      : visibleItems.length;

  const resetFilters = () => {
    setStatus("all");
    setQuery("");
    setDebouncedQuery("");
    setPeriod(createTransactionPeriod("all"));
  };

  const retry = () => setRefreshTick((tick) => tick + 1);

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore || remote.meta === null) return;

    const nextPage = remote.page + 1;
    const seq = ++requestSeq.current;
    setLoadingMore(true);

    fetchTransactions({
      q: debouncedQuery || undefined,
      status,
      from: fromParam,
      to: toParam,
      page: nextPage,
      perPage: PAGE_SIZE,
    })
      .then((result) => {
        if (seq !== requestSeq.current) return;
        mergeTransactionsCache(result.items);
        setRemote((current) => {
          if (current.key !== requestQueryKey) return current;
          const seen = new Set(current.items.map((item) => item.id));
          const appended = result.items.filter((item) => !seen.has(item.id));
          return {
            key: current.key,
            items: [...current.items, ...appended],
            meta: result.meta,
            page: nextPage,
          };
        });
        setFetchError(null);
      })
      .catch((error: unknown) => {
        if (seq !== requestSeq.current) return;
        setFetchError(describeTransactionError(error));
      })
      .finally(() => {
        setLoadingMore(false);
      });
  };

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

      <section aria-label="Daftar transaksi" className="border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[16px] font-bold leading-tight">Daftar Transaksi</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {formatNumber(visibleItems.length)} dari {formatNumber(totalCount)}{" "}
              transaksi
            </p>
          </div>
          <span className="text-[13px] font-medium text-muted" aria-live="polite">
            {loading
              ? "Memuat…"
              : fetchError
                ? "Data tersimpan"
                : serverAligned
                  ? "Terbaru"
                  : "Memuat…"}
          </span>
        </div>

        {showOfflineBanner && (
          <div
            role="status"
            className="mx-4 mt-3 flex items-start gap-2 rounded-[6px] border border-warning/30 bg-warning-soft px-3 py-2.5 text-warning"
          >
            <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold">
                Menampilkan data terakhir tersimpan.
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                {fetchError} Data bisa berbeda dari server sampai koneksi pulih.
              </p>
            </div>
          </div>
        )}

        {showLoadingPanel ? (
          <div className="px-6 py-14 text-center" role="status">
            <p className="text-[15px] font-medium text-muted">Memuat transaksi…</p>
          </div>
        ) : showErrorPanel ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[16px] font-semibold">Tidak dapat memuat riwayat</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {fetchError} Periksa koneksi ke server lalu coba lagi.
            </p>
            <button
              type="button"
              onClick={retry}
              className="mt-4 inline-flex h-11 items-center rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              Coba lagi
            </button>
          </div>
        ) : visibleItems.length === 0 ? (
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
              {visibleItems.map((transaction) => (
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
                      {formatNumber(Math.ceil(transaction.itemCount))} barang
                    </span>

                    <span className="text-[13px] text-muted">
                      <PaymentMethodLabel
                        method={transaction.paymentMethods[0] ?? null}
                      />
                    </span>

                    <span>
                      <TransactionBadge transaction={transaction} />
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
              {visibleItems.map((transaction) => (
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
                      <TransactionBadge transaction={transaction} />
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
                              {formatNumber(Math.ceil(transaction.itemCount))} barang
                            </span>
                            <span
                              className="size-1.5 rounded-full bg-line"
                              aria-hidden
                            />
                            <PaymentMethodLabel
                              method={transaction.paymentMethods[0] ?? null}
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

        {hasMore && !showLoadingPanel && !showErrorPanel && (
          <div className="flex justify-center border-t border-line px-4 py-3">
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loading || loadingMore}
              className="inline-flex h-11 items-center justify-center rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loadingMore ? "Memuat…" : "Muat lebih banyak"}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[13px] text-muted">
          <span>
            Menampilkan {formatNumber(visibleItems.length)} dari{" "}
            {formatNumber(totalCount)} transaksi
          </span>
          <span>
            {fetchError
              ? "Data tersimpan di perangkat"
              : serverAligned
                ? "Tersimpan di server"
                : "Memuat data terbaru…"}
          </span>
        </div>
      </section>
    </div>
  );
}

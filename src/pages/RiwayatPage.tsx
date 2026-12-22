import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Plus, WifiOff } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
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
  formatQuantities,
  formatRupiah,
  getInitials,
} from "../lib/format";
import { subscribeSyncQueue } from "../lib/sync-queue";
import {
  createTransactionPeriod,
  isTransactionInPeriod,
  isTransactionPeriodValid,
  type TransactionPeriod,
  type TransactionPeriodPreset,
} from "../lib/transaction-period";
import {
  describeTransactionError,
  fetchTransactions,
  loadLocalQueueSummaries,
  loadTransactionsCache,
  mergeTransactionsCache,
  summarizeTransactions,
  type TransactionStatusCounts,
  type TransactionSummary,
  type TransactionSummaryStats,
  type TransactionsListMeta,
} from "../lib/transactions-api";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const VIEW_STATE_KEY = "kasirpro:riwayat-view:v1";

const ROW_GRID =
  "xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_120px_132px_104px_124px_24px]";

type RemoteList = {
  key: string;
  items: TransactionSummary[];
  meta: TransactionsListMeta | null;
  page: number;
};

type SavedView = {
  search: string;
  pages: number;
  scrollY: number;
};

type StatTile = {
  key: string;
  label: string;
  value: string;
  helper: string;
  figure?: boolean;
};

function readSavedView(): SavedView | null {
  try {
    const raw = window.sessionStorage.getItem(VIEW_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedView>;
    if (
      typeof parsed.search === "string" &&
      typeof parsed.pages === "number" &&
      typeof parsed.scrollY === "number"
    ) {
      return { search: parsed.search, pages: parsed.pages, scrollY: parsed.scrollY };
    }
  } catch {
    // sessionStorage tidak tersedia atau data rusak.
  }
  return null;
}

function writeSavedView(view: SavedView): void {
  try {
    window.sessionStorage.setItem(VIEW_STATE_KEY, JSON.stringify(view));
  } catch {
    // abaikan
  }
}

function clearSavedView(): void {
  try {
    window.sessionStorage.removeItem(VIEW_STATE_KEY);
  } catch {
    // abaikan
  }
}

function parseStatusParam(value: string | null): StatusFilter {
  return value === "completed" || value === "voided" ? value : "all";
}

function parsePeriodParams(
  presetParam: string | null,
  from: string | null,
  to: string | null,
): TransactionPeriod {
  if (presetParam === "today" || presetParam === "7d" || presetParam === "month") {
    return createTransactionPeriod(presetParam as TransactionPeriodPreset);
  }

  if (presetParam === "custom") {
    const candidate: TransactionPeriod = {
      preset: "custom",
      start: from ?? "",
      end: to ?? "",
    };
    return isTransactionPeriodValid(candidate)
      ? candidate
      : createTransactionPeriod("all");
  }

  return createTransactionPeriod("all");
}

function matchesKeyword(transaction: TransactionSummary, keyword: string): boolean {
  if (keyword === "") return true;

  const customer = (transaction.customerName ?? "").trim().toLowerCase();
  if (transaction.number.toLowerCase().includes(keyword)) return true;
  if (customer.includes(keyword)) return true;

  return keyword === "umum" && customer === "";
}

function sortNewest(items: TransactionSummary[]): TransactionSummary[] {
  return [...items].sort((a, b) => {
    const timeA = new Date(a.occurredAt).getTime();
    const timeB = new Date(b.occurredAt).getTime();
    return (Number.isNaN(timeB) ? 0 : timeB) - (Number.isNaN(timeA) ? 0 : timeA);
  });
}

function productCountLabel(transaction: TransactionSummary): string | null {
  const count = transaction.productCount;
  if (count > 0) return `${formatNumber(count)} produk`;
  if (transaction.quantities.length > 0) {
    return `${formatNumber(transaction.quantities.length)} produk`;
  }
  return null;
}

function transactionMetaLabel(transaction: TransactionSummary): string {
  const parts = [
    productCountLabel(transaction),
    formatQuantities(transaction.quantities) || null,
  ].filter((part): part is string => part !== null && part !== "");
  return parts.join(" · ");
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
  const [searchParams, setSearchParams] = useSearchParams();
  const status = parseStatusParam(searchParams.get("status"));
  const urlQuery = searchParams.get("q") ?? "";
  const periodParam = searchParams.get("period");
  const fromParamRaw = searchParams.get("from");
  const toParamRaw = searchParams.get("to");
  const currentSearch = searchParams.toString();
  const period = useMemo(
    () => parsePeriodParams(periodParam, fromParamRaw, toParamRaw),
    [periodParam, fromParamRaw, toParamRaw],
  );

  const [query, setQuery] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery.trim());
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [remote, setRemote] = useState<RemoteList>({
    key: "",
    items: [],
    meta: null,
    page: 1,
  });
  const requestSeq = useRef(0);
  const restoredKeyRef = useRef<string | null>(null);
  const currentSearchRef = useRef(currentSearch);
  currentSearchRef.current = currentSearch;

  const fromParam = period.preset === "all" ? undefined : period.start || undefined;
  const toParam = period.preset === "all" ? undefined : period.end || undefined;
  const requestQueryKey = useMemo(
    () => JSON.stringify([status, debouncedQuery, period.preset, period.start, period.end]),
    [status, debouncedQuery, period],
  );

  const updateParams = (mutate: (params: URLSearchParams) => void) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        mutate(next);
        return next;
      },
      { replace: true },
    );
  };

  useEffect(() => {
    const nextQuery = query.trim();
    const timer = window.setTimeout(() => {
      setDebouncedQuery(nextQuery);
      const currentQuery = new URLSearchParams(window.location.search).get("q") ?? "";
      if (nextQuery === currentQuery) return;
      updateParams((params) => {
        if (nextQuery === "") params.delete("q");
        else params.set("q", nextQuery);
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    if (urlQuery !== debouncedQuery) {
      setQuery(urlQuery);
      setDebouncedQuery(urlQuery.trim());
    }
  }, [urlQuery, debouncedQuery]);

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
    let cancelled = false;
    setLoading(true);
    setLoadingMore(false);
    setLoadMoreError(null);

    const activeSearch = currentSearchRef.current;
    const saved = readSavedView();
    const canRestore =
      saved !== null &&
      saved.search === activeSearch &&
      restoredKeyRef.current !== activeSearch;
    const targetPages = canRestore && saved ? Math.max(1, Math.min(saved.pages, 10)) : 1;

    const run = async () => {
      const first = await fetchTransactions({
        q: debouncedQuery || undefined,
        status,
        from: fromParam,
        to: toParam,
        page: 1,
        perPage: PAGE_SIZE,
      });
      if (seq !== requestSeq.current || cancelled) return;
      if (canRestore) restoredKeyRef.current = activeSearch;
      mergeTransactionsCache(first.items);

      let items = first.items;
      let meta = first.meta;
      let page = 1;
      const maxPage = Math.min(targetPages, first.meta.lastPage);

      for (let nextPage = 2; nextPage <= maxPage; nextPage += 1) {
        const result = await fetchTransactions({
          q: debouncedQuery || undefined,
          status,
          from: fromParam,
          to: toParam,
          page: nextPage,
          perPage: PAGE_SIZE,
        });
        if (seq !== requestSeq.current || cancelled) return;
        mergeTransactionsCache(result.items);
        const seen = new Set(items.map((item) => item.id));
        items = [...items, ...result.items.filter((item) => !seen.has(item.id))];
        meta = result.meta;
        page = nextPage;
      }

      setRemote({
        key: requestQueryKey,
        items,
        meta,
        page,
      });
      setFetchError(null);
      setLoading(false);

      if (canRestore && saved) {
        const scrollY = saved.scrollY;
        window.setTimeout(() => {
          window.scrollTo(0, scrollY);
          clearSavedView();
        }, 0);
      }
    };

    run().catch((error: unknown) => {
      if (seq !== requestSeq.current || cancelled) return;
      setFetchError(describeTransactionError(error));
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestQueryKey, refreshTick]);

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

  const dataUnavailable =
    !serverAligned && fetchError !== null && cachedCount === 0 && localAll.length === 0;
  const statsPending =
    loading && !serverAligned && cachedCount === 0 && localAll.length === 0;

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

  const localCompletedCount = localBase.filter(
    (transaction) => transaction.status === "completed",
  ).length;
  const localVoidedCount = localBase.filter(
    (transaction) => transaction.status === "voided",
  ).length;
  const counts: Record<StatusFilter, number | null> = dataUnavailable
    ? { all: null, completed: null, voided: null }
    : {
        all: baseCounts.all + localBase.length,
        completed: baseCounts.completed + localCompletedCount,
        voided: baseCounts.voided + localVoidedCount,
      };

  const cachedSummary = useMemo(
    () => summarizeTransactions(cachedFiltered),
    [cachedFiltered],
  );
  const localSummary = useMemo(
    () => summarizeTransactions(localFiltered),
    [localFiltered],
  );
  const baseSummary: TransactionSummaryStats =
    serverAligned && remote.meta ? remote.meta.summary : cachedSummary;
  const summary: TransactionSummaryStats = {
    total: baseSummary.total + localSummary.total,
    completedCount: baseSummary.completedCount + localSummary.completedCount,
    completedRevenue: baseSummary.completedRevenue + localSummary.completedRevenue,
    openCount: baseSummary.openCount + localSummary.openCount,
    voidedCount: baseSummary.voidedCount + localSummary.voidedCount,
    voidedTotal: baseSummary.voidedTotal + localSummary.voidedTotal,
  };

  const stats = useMemo<StatTile[]>(() => {
    const showValue = (value: string) =>
      dataUnavailable || statsPending ? "—" : value;
    const helperText = (text: string) =>
      dataUnavailable
        ? "Tidak tersedia offline"
        : statsPending
          ? "Memuat ringkasan…"
          : text;

    if (status === "completed") {
      return [
        {
          key: "completed",
          label: "Jumlah transaksi selesai",
          value: showValue(formatNumber(summary.completedCount)),
          helper: helperText("transaksi sesuai filter"),
        },
        {
          key: "revenue",
          label: "Omzet",
          value: showValue(formatRupiah(summary.completedRevenue)),
          helper: helperText("dari transaksi selesai"),
          figure: true,
        },
      ];
    }

    if (status === "voided") {
      return [
        {
          key: "voided",
          label: "Jumlah transaksi batal",
          value: showValue(formatNumber(summary.voidedCount)),
          helper: helperText("transaksi sesuai filter"),
        },
        {
          key: "voidedTotal",
          label: "Nilai dibatalkan",
          value: showValue(formatRupiah(summary.voidedTotal)),
          helper: helperText("tidak dihitung omzet"),
        },
      ];
    }

    return [
      {
        key: "total",
        label: "Jumlah transaksi",
        value: showValue(formatNumber(summary.total)),
        helper: helperText("semua status"),
      },
      {
        key: "revenue",
        label: "Omzet",
        value: showValue(formatRupiah(summary.completedRevenue)),
        helper: helperText("dari transaksi selesai"),
        figure: true,
      },
      {
        key: "voidedTotal",
        label: "Nilai dibatalkan",
        value: showValue(formatRupiah(summary.voidedTotal)),
        helper: helperText("tidak dihitung omzet"),
      },
    ];
  }, [dataUnavailable, statsPending, status, summary]);

  const hasActiveFilters =
    status !== "all" || liveKeyword !== "" || period.preset !== "all";
  const noStoredData = cachedCount === 0 && localAll.length === 0;
  const showLoadingPanel = loading && visibleItems.length === 0 && !fetchError;
  const showErrorPanel = !loading && fetchError !== null && noStoredData;
  const showOfflineBanner = fetchError !== null && !noStoredData;
  const hasMore =
    serverAligned &&
    remote.meta !== null &&
    remote.page < remote.meta.lastPage;
  const totalCount =
    serverAligned && remote.meta
      ? remote.meta.total + localFiltered.length
      : visibleItems.length;

  const resetFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setLoadMoreError(null);
    clearSavedView();
    updateParams((params) => {
      params.delete("q");
      params.delete("status");
      params.delete("period");
      params.delete("from");
      params.delete("to");
    });
  };

  const handleStatusChange = (nextStatus: StatusFilter) => {
    setLoadMoreError(null);
    updateParams((params) => {
      if (nextStatus === "all") params.delete("status");
      else params.set("status", nextStatus);
    });
  };

  const handlePeriodChange = (nextPeriod: TransactionPeriod) => {
    setLoadMoreError(null);
    updateParams((params) => {
      if (nextPeriod.preset === "all") {
        params.delete("period");
        params.delete("from");
        params.delete("to");
      } else if (nextPeriod.preset === "custom") {
        params.set("period", "custom");
        params.set("from", nextPeriod.start);
        params.set("to", nextPeriod.end);
      } else {
        params.set("period", nextPeriod.preset);
        params.delete("from");
        params.delete("to");
      }
    });
  };

  const retry = () => setRefreshTick((tick) => tick + 1);

  const rememberView = () => {
    writeSavedView({
      search: currentSearch,
      pages: remote.page || 1,
      scrollY: window.scrollY,
    });
  };

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore || remote.meta === null) return;

    const nextPage = remote.page + 1;
    const seq = ++requestSeq.current;
    setLoadingMore(true);
    setLoadMoreError(null);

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
      })
      .catch((error: unknown) => {
        if (seq !== requestSeq.current) return;
        setLoadMoreError(describeTransactionError(error));
      })
      .finally(() => {
        setLoadingMore(false);
      });
  };

  const returnPath = `/riwayat${currentSearch ? `?${currentSearch}` : ""}`;

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[18px] font-bold tracking-tight sm:text-[22px]">
            Riwayat Transaksi
          </h1>
          <p className="mt-1 hidden max-w-md text-pretty text-[13px] leading-relaxed text-muted sm:block">
            Semua penjualan tersimpan rapi dan bisa ditelusuri.
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] bg-brand px-3 text-[14px] font-bold text-on-brand transition-colors hover:bg-brand-strong sm:px-4 sm:text-[15px]"
        >
          <Plus className="size-[18px]" strokeWidth={2.4} aria-hidden />
          Transaksi Baru
        </Link>
      </div>

      <TransactionFilters
        status={status}
        counts={counts}
        onStatusChange={handleStatusChange}
        query={query}
        onQueryChange={setQuery}
        period={period}
        onPeriodChange={handlePeriodChange}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      <section
        aria-label="Ringkasan transaksi"
        aria-busy={statsPending}
        className={[
          "grid border border-line bg-surface",
          stats.length === 3 ? "grid-cols-3" : "grid-cols-2",
        ].join(" ")}
      >
        {stats.map((stat, index) => (
          <div
            key={stat.key}
            className={[
              "min-w-0 px-2.5 py-2 sm:px-4 sm:py-3.5 lg:px-5",
              index > 0 ? "border-l border-line" : "",
            ].join(" ")}
          >
            <p className="text-[12px] font-bold leading-tight text-muted sm:text-[12px]">
              {stat.label}
            </p>
            <p
              className={[
                "mt-0.5 truncate text-[15px] font-bold leading-tight tabular sm:mt-1 sm:text-[18px]",
                stat.figure ? "text-brand" : "text-foreground",
              ].join(" ")}
            >
              {stat.value}
            </p>
            <p className="mt-0.5 hidden truncate text-[13px] text-muted sm:block">
              {stat.helper}
            </p>
          </div>
        ))}
      </section>

      <section aria-label="Daftar transaksi" className="border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 sm:py-3">
          <div>
            <h2 className="text-[16px] font-bold leading-tight">Daftar Transaksi</h2>
            <p className="mt-0.5 text-[13px] text-muted" aria-live="polite">
              {dataUnavailable
                ? "Tidak tersedia offline"
                : showLoadingPanel
                  ? "Memuat transaksi…"
                  : `${formatNumber(visibleItems.length)} dari ${formatNumber(totalCount)} transaksi`}
            </p>
          </div>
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
            <div
              aria-hidden="true"
              className={[
                "hidden items-center gap-2 border-b border-line bg-surface-muted/40 px-4 py-2 text-[12px] font-bold text-muted xl:grid",
                ROW_GRID,
              ].join(" ")}
            >
              <span>Transaksi</span>
              <span>Pelanggan</span>
              <span>Produk</span>
              <span>Pembayaran</span>
              <span>Status</span>
              <span className="text-right">Total</span>
              <span />
            </div>

            <ul className="hidden divide-y divide-line xl:block">
              {visibleItems.map((transaction) => {
                const productText = productCountLabel(transaction);
                const quantityText = formatQuantities(transaction.quantities);

                return (
                  <li key={transaction.id}>
                    <Link
                      to={`/riwayat/${transaction.id}`}
                      state={{ from: returnPath }}
                      onClick={rememberView}
                      className={[
                        "group grid min-h-[44px] items-center gap-2 px-4 py-2.5 transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand",
                        ROW_GRID,
                      ].join(" ")}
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

                      <span className="min-w-0 text-[13px] text-muted">
                        {productText ? (
                          <span className="block text-[14px] font-medium text-foreground">
                            {productText}
                          </span>
                        ) : (
                          <span className="block text-[14px] font-medium text-foreground">
                            —
                          </span>
                        )}
                        {quantityText && (
                          <span
                            title={quantityText}
                            className="block truncate text-[12px] tabular"
                          >
                            {quantityText}
                          </span>
                        )}
                      </span>

                      <span className="min-w-0 text-[13px] text-muted">
                        <PaymentMethodLabel methods={transaction.paymentMethods} />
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
                );
              })}
            </ul>

            <ul className="divide-y divide-line xl:hidden">
              {visibleItems.map((transaction) => {
                const metaText = transactionMetaLabel(transaction);

                return (
                  <li key={transaction.id}>
                    <Link
                      to={`/riwayat/${transaction.id}`}
                      state={{ from: returnPath }}
                      onClick={rememberView}
                      className="block min-h-[44px] px-4 py-3 text-left transition-colors active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex min-w-0 items-baseline gap-1.5 text-[13px] text-muted">
                          <span className="truncate text-[15px] font-semibold tabular text-brand">
                            {transaction.number}
                          </span>
                          <span aria-hidden>·</span>
                          <span className="truncate">
                            {formatDateTime(transaction.occurredAt)}
                          </span>
                        </p>
                        <span className="shrink-0">
                          <TransactionBadge transaction={transaction} />
                        </span>
                      </div>

                      <div className="mt-1 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
                            <span className="truncate text-[14px] font-medium text-foreground">
                              {transaction.customerName ?? "Umum"}
                            </span>
                            <span aria-hidden>·</span>
                            <span className="min-w-0">
                              <PaymentMethodLabel methods={transaction.paymentMethods} />
                            </span>
                          </div>
                          {metaText && (
                            <p className="mt-0.5 text-[12px] text-muted tabular">
                              {metaText}
                            </p>
                          )}
                        </div>

                        <span
                          className={[
                            "shrink-0 text-[15px] font-bold tabular",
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
                );
              })}
            </ul>
          </>
        )}

        {hasMore && !showLoadingPanel && !showErrorPanel && (
          <div className="border-t border-line px-4 py-3">
            {loadMoreError ? (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
                <p role="alert" className="text-[13px] font-semibold text-danger">
                  Gagal memuat transaksi berikutnya. {loadMoreError}
                </p>
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex h-11 items-center justify-center rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loadingMore ? "Memuat…" : "Coba lagi"}
                </button>
              </div>
            ) : (
              <div className="flex justify-center">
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
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-2.5 text-[13px] text-muted">
          {!fetchError && (
            <span>
              {serverAligned ? "Tersimpan di server" : "Memuat data terbaru…"}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

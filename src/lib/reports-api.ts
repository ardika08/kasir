import { ApiError, API_BASE_URL, apiRequest, getStoreId } from "./api";
import {
  parseISODate,
  rangeDayCount,
  shiftISODate,
  toISODate,
  type DateRange,
} from "./date-range";
import { loadInventoryProducts } from "./inventory-storage";
import type { InventoryProduct } from "../data/inventory";
import { readStorage, writeStorage } from "./storage";
import { loadSyncQueue, type SyncQueueItem } from "./sync-queue";
import {
  mapQueuedTransaction,
  type PaymentMethod,
  type TransactionDetail,
} from "./transactions-api";

/* ---------- Types ---------- */

export type PaymentMethodTotals = Record<PaymentMethod, number>;

export type ReportSummaryData = {
  from: string;
  to: string;
  transactionsCount: number;
  itemsSold: number;
  subtotal: number;
  discountTotal: number;
  total: number;
  cashIn: number;
  byMethod: PaymentMethodTotals;
};

export type ReportDailyPoint = {
  date: string;
  transactionsCount: number;
  total: number;
};

export type ReportMonthlyPoint = {
  period: string;
  transactionsCount: number;
  total: number;
};

export type ReportTopProduct = {
  productId: string | null;
  name: string;
  sku: string | null;
  unit: string | null;
  qty: number;
  grossSales: number;
  discountTotal: number;
  netSales: number;
};

export type ReportTrendPoint = {
  label: string;
  fullLabel: string;
  value: number;
};

export type ServerReportData = {
  summary: ReportSummaryData;
  dailyTrend: ReportDailyPoint[];
  monthlyTrend: ReportMonthlyPoint[];
  topProducts: ReportTopProduct[];
  previousDailyTrend: ReportDailyPoint[];
  previousMonthlyTrend: ReportMonthlyPoint[];
};

export type ReportPeriodData = ServerReportData & {
  dailySeries: ReportTrendPoint[];
  monthlySeries: ReportTrendPoint[];
  previousDailySeries: ReportTrendPoint[];
  previousMonthlySeries: ReportTrendPoint[];
  localCount: number;
  localTotal: number;
};

export type ReportErrorKind = "offline" | "unreachable" | "server" | "unknown";

export type ReportErrorInfo = {
  kind: ReportErrorKind;
  title: string;
  message: string;
};

/* ---------- Raw backend shapes ---------- */

type ApiReportSummaryBody = {
  from?: unknown;
  to?: unknown;
  transactions_count?: unknown;
  items_sold?: unknown;
  subtotal?: unknown;
  discount_total?: unknown;
  total?: unknown;
  cash_in?: unknown;
  by_method?: Record<string, unknown> | null;
};

type ApiReportSummaryResponse = {
  data: {
    summary: ApiReportSummaryBody;
    daily_trend?: Array<Record<string, unknown>>;
    monthly_trend?: Array<Record<string, unknown>>;
  };
};

type ApiReportTopProductsResponse = {
  data: Array<Record<string, unknown>>;
};

/* ---------- Mapping ---------- */

function finiteNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function mapSummary(raw: ApiReportSummaryBody | undefined, range: DateRange): ReportSummaryData {
  const byMethod = raw?.by_method ?? {};

  return {
    from: nullableString(raw?.from) ?? range.start,
    to: nullableString(raw?.to) ?? range.end,
    transactionsCount: finiteNumber(raw?.transactions_count),
    itemsSold: finiteNumber(raw?.items_sold),
    subtotal: finiteNumber(raw?.subtotal),
    discountTotal: finiteNumber(raw?.discount_total),
    total: finiteNumber(raw?.total),
    cashIn: finiteNumber(raw?.cash_in),
    byMethod: {
      cash: finiteNumber(byMethod.cash),
      qris: finiteNumber(byMethod.qris),
      transfer: finiteNumber(byMethod.transfer),
      card: finiteNumber(byMethod.card),
    },
  };
}

function mapDailyTrend(raw: Array<Record<string, unknown>> | undefined): ReportDailyPoint[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((row) => ({
      date: typeof row.date === "string" ? row.date : "",
      transactionsCount: finiteNumber(row.transactions_count),
      total: finiteNumber(row.total),
    }))
    .filter((row) => row.date !== "")
    .sort((a, b) => a.date.localeCompare(b.date));
}

function mapMonthlyTrend(raw: Array<Record<string, unknown>> | undefined): ReportMonthlyPoint[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((row) => ({
      period: typeof row.period === "string" ? row.period : "",
      transactionsCount: finiteNumber(row.transactions_count),
      total: finiteNumber(row.total),
    }))
    .filter((row) => row.period !== "")
    .sort((a, b) => a.period.localeCompare(b.period));
}

function mapTopProducts(raw: Array<Record<string, unknown>> | undefined): ReportTopProduct[] {
  if (!Array.isArray(raw)) return [];

  return raw.map((row) => ({
    productId: nullableString(row.product_id),
    name: nullableString(row.product_name) ?? "Produk",
    sku: nullableString(row.sku),
    unit: nullableString(row.unit_name),
    qty: finiteNumber(row.qty_sold),
    grossSales: finiteNumber(row.gross_sales),
    discountTotal: finiteNumber(row.discount_total),
    netSales: finiteNumber(row.net_sales),
  }));
}

/* ---------- Fetch ---------- */

const inflight = new Map<string, Promise<unknown>>();

function dedupe<T>(key: string, factory: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;

  const promise = factory().finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, promise);
  return promise;
}

export function reportQuery(range: DateRange): string {
  return new URLSearchParams({
    store_id: getStoreId(),
    from: range.start,
    to: range.end,
  }).toString();
}

export type SummaryBundle = {
  summary: ReportSummaryData;
  dailyTrend: ReportDailyPoint[];
  monthlyTrend: ReportMonthlyPoint[];
};

export function fetchReportSummaryBundle(range: DateRange): Promise<SummaryBundle> {
  const query = reportQuery(range);

  return dedupe(`summary:${query}`, async () => {
    const response = await apiRequest<ApiReportSummaryResponse>(`/reports/summary?${query}`);
    return {
      summary: mapSummary(response.data?.summary, range),
      dailyTrend: mapDailyTrend(response.data?.daily_trend),
      monthlyTrend: mapMonthlyTrend(response.data?.monthly_trend),
    };
  });
}

async function fetchReportTopProducts(range: DateRange): Promise<ReportTopProduct[]> {
  const query = reportQuery(range);

  const response = await dedupe(`top-products:${query}`, () =>
    apiRequest<ApiReportTopProductsResponse>(`/reports/top-products?${query}`),
  );
  return mapTopProducts(response.data);
}

function shiftMonthISO(isoDate: string, months: number): string {
  const source = parseISODate(isoDate);
  const year = source.getFullYear();
  const month = source.getMonth();
  const day = source.getDate();
  const target = new Date(year, month + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return toISODate(target);
}

export function previousPeriodRange(range: DateRange, mode: "daily" | "monthly"): DateRange {
  if (mode === "daily") {
    const days = Math.max(1, rangeDayCount(range));
    return {
      preset: "custom",
      start: shiftISODate(range.start, -days),
      end: shiftISODate(range.start, -1),
    };
  }

  const start = parseISODate(range.start);
  const end = parseISODate(range.end);
  const monthSpan =
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) + 1;
  const months = Math.max(1, monthSpan);

  return {
    preset: "custom",
    start: shiftMonthISO(range.start, -months),
    end: shiftMonthISO(range.end, -months),
  };
}

export async function loadServerReport(range: DateRange): Promise<ServerReportData> {
  const dailyPrevRange = previousPeriodRange(range, "daily");
  const monthlyPrevRange = previousPeriodRange(range, "monthly");

  const [current, products] = await Promise.all([
    fetchReportSummaryBundle(range),
    fetchReportTopProducts(range),
  ]);

  let previousDailyTrend: ReportDailyPoint[] = [];
  let previousMonthlyTrend: ReportMonthlyPoint[] = [];

  const previousSummary = fetchReportSummaryBundle(dailyPrevRange).catch(() => null);
  const previousMonthlySummary =
    dailyPrevRange.start === monthlyPrevRange.start && dailyPrevRange.end === monthlyPrevRange.end
      ? previousSummary
      : fetchReportSummaryBundle(monthlyPrevRange).catch(() => null);

  const [dailyPrevious, monthlyPrevious] = await Promise.all([
    previousSummary,
    previousMonthlySummary,
  ]);

  if (dailyPrevious) previousDailyTrend = dailyPrevious.dailyTrend;
  if (monthlyPrevious) previousMonthlyTrend = monthlyPrevious.monthlyTrend;

  return {
    summary: current.summary,
    dailyTrend: current.dailyTrend,
    monthlyTrend: current.monthlyTrend,
    topProducts: products,
    previousDailyTrend,
    previousMonthlyTrend,
  };
}

/* ---------- Trend series ---------- */

const weekdayShortFormatter = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
const weekdayFullFormatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "short",
});
const monthShortFormatter = new Intl.DateTimeFormat("id-ID", { month: "short" });
const monthLongFormatter = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" });

function dailyPoint(date: Date, value: number): ReportTrendPoint {
  return {
    label: weekdayShortFormatter.format(date),
    fullLabel: weekdayFullFormatter.format(date),
    value,
  };
}

function monthlyPoint(period: string, value: number): ReportTrendPoint {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, (month ?? 1) - 1, 1);
  return {
    label: monthShortFormatter.format(date),
    fullLabel: monthLongFormatter.format(date),
    value,
  };
}

export function buildDailySeries(range: DateRange, rows: ReportDailyPoint[]): ReportTrendPoint[] {
  if (rows.length === 0) return [];

  const byDate = new Map(rows.map((row) => [row.date, row.total]));
  const days = rangeDayCount(range);

  if (days > 0 && days <= 31) {
    const series: ReportTrendPoint[] = [];
    for (let index = 0; index < days; index += 1) {
      const iso = shiftISODate(range.start, index);
      series.push(dailyPoint(parseISODate(iso), byDate.get(iso) ?? 0));
    }
    return series;
  }

  return [...rows]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((row) => dailyPoint(parseISODate(row.date), row.total));
}

export function buildMonthlySeries(
  range: DateRange,
  rows: ReportMonthlyPoint[],
): ReportTrendPoint[] {
  if (rows.length === 0) return [];

  const byPeriod = new Map(rows.map((row) => [row.period, row.total]));
  const start = parseISODate(range.start);
  const end = parseISODate(range.end);
  const series: ReportTrendPoint[] = [];

  let year = start.getFullYear();
  let month = start.getMonth();

  while (year < end.getFullYear() || (year === end.getFullYear() && month <= end.getMonth())) {
    const period = `${year}-${String(month + 1).padStart(2, "0")}`;
    series.push(monthlyPoint(period, byPeriod.get(period) ?? 0));
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }

  return series;
}

/* ---------- Local queue merge ---------- */

function isDateInRange(occurredAt: string, start: string, end: string): boolean {
  const date = new Date(occurredAt);
  if (Number.isNaN(date.getTime())) return false;

  const iso = toISODate(date);
  return iso >= start && iso <= end;
}

export function mapQueuedTransactionsInRange(
  queue: SyncQueueItem[],
  range: DateRange,
  products: InventoryProduct[] = loadInventoryProducts(),
): TransactionDetail[] {
  const productsById = new Map(products.map((product) => [product.id, product]));

  return queue
    .filter((item) => item.type === "transaction")
    .map((item) => mapQueuedTransaction(item, products, productsById))
    .filter(
      (transaction) =>
        transaction.status === "completed" &&
        isDateInRange(transaction.occurredAt, range.start, range.end),
    );
}

export function applyLocalQueue(
  serverData: ServerReportData,
  range: DateRange,
  queue: SyncQueueItem[],
): ReportPeriodData {
  const localTransactions = mapQueuedTransactionsInRange(queue, range);

  const dailyRows = new Map(
    serverData.dailyTrend.map((row) => [
      row.date,
      { date: row.date, transactionsCount: row.transactionsCount, total: row.total },
    ]),
  );
  const monthlyRows = new Map(
    serverData.monthlyTrend.map((row) => [
      row.period,
      { period: row.period, transactionsCount: row.transactionsCount, total: row.total },
    ]),
  );

  const summary: ReportSummaryData = {
    ...serverData.summary,
    byMethod: { ...serverData.summary.byMethod },
  };
  const topProducts = serverData.topProducts.map((product) => ({ ...product }));

  for (const transaction of localTransactions) {
    const localTotal = transaction.total;

    summary.transactionsCount += 1;
    summary.itemsSold += transaction.itemCount;
    summary.subtotal += transaction.subtotal;
    summary.discountTotal += transaction.discountTotal;
    summary.total += localTotal;
    summary.cashIn += transaction.paidTotal;

    for (const payment of transaction.payments) {
      summary.byMethod[payment.method] += payment.amount;
    }

    const date = new Date(transaction.occurredAt);
    if (!Number.isNaN(date.getTime())) {
      const iso = toISODate(date);
      const day = dailyRows.get(iso) ?? { date: iso, transactionsCount: 0, total: 0 };
      day.transactionsCount += 1;
      day.total += localTotal;
      dailyRows.set(iso, day);

      const period = iso.slice(0, 7);
      const month = monthlyRows.get(period) ?? { period, transactionsCount: 0, total: 0 };
      month.transactionsCount += 1;
      month.total += localTotal;
      monthlyRows.set(period, month);
    }

    for (const line of transaction.items) {
      let existing = topProducts.find(
        (product) =>
          product.name === line.name && (product.unit ?? "") === (line.unit ?? ""),
      );

      if (!existing) {
        existing = {
          productId: null,
          name: line.name,
          sku: line.sku,
          unit: line.unit,
          qty: 0,
          grossSales: 0,
          discountTotal: 0,
          netSales: 0,
        };
        topProducts.push(existing);
      }

      existing.qty += line.qty;
      existing.grossSales += line.grossAmount;
      existing.discountTotal += line.discountAmount;
      existing.netSales += line.subtotal;
    }
  }

  topProducts.sort((a, b) => b.qty - a.qty);

  const dailyTrend = [...dailyRows.values()].sort((a, b) => a.date.localeCompare(b.date));
  const monthlyTrend = [...monthlyRows.values()].sort((a, b) => a.period.localeCompare(b.period));
  const previousDailySeries = buildDailySeries(
    previousPeriodRange(range, "daily"),
    serverData.previousDailyTrend,
  );
  const previousMonthlySeries = buildMonthlySeries(
    previousPeriodRange(range, "monthly"),
    serverData.previousMonthlyTrend,
  );

  return {
    summary,
    dailyTrend,
    monthlyTrend,
    topProducts,
    previousDailyTrend: serverData.previousDailyTrend,
    previousMonthlyTrend: serverData.previousMonthlyTrend,
    dailySeries: buildDailySeries(range, dailyTrend),
    monthlySeries: buildMonthlySeries(range, monthlyTrend),
    previousDailySeries,
    previousMonthlySeries,
    localCount: localTransactions.length,
    localTotal: localTransactions.reduce((total, transaction) => total + transaction.total, 0),
  };
}

/* ---------- Cache ---------- */

export const REPORTS_CACHE_KEY = "kasirpro:reports-cache:v1";

const MAX_CACHED_REPORTS = 24;

type ReportCacheRecord = {
  savedAt: string;
  data: ServerReportData;
};

type StoredReportsCache = {
  version: 1;
  records: Record<string, ReportCacheRecord>;
};

export function reportCacheKey(range: DateRange): string {
  return `${range.start}_${range.end}`;
}

function isServerReportData(value: unknown): value is ServerReportData {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<ServerReportData>;
  return (
    typeof record.summary === "object" &&
    record.summary !== null &&
    Array.isArray(record.dailyTrend) &&
    Array.isArray(record.monthlyTrend) &&
    Array.isArray(record.topProducts) &&
    Array.isArray(record.previousDailyTrend) &&
    Array.isArray(record.previousMonthlyTrend)
  );
}

function loadCache(): StoredReportsCache {
  const stored = readStorage<Partial<StoredReportsCache> | null>(REPORTS_CACHE_KEY, null);
  if (!stored || stored.version !== 1 || !stored.records || typeof stored.records !== "object") {
    return { version: 1, records: {} };
  }

  const records: Record<string, ReportCacheRecord> = {};
  for (const [key, value] of Object.entries(stored.records)) {
    if (
      value &&
      typeof value === "object" &&
      typeof value.savedAt === "string" &&
      isServerReportData(value.data)
    ) {
      records[key] = value;
    }
  }

  return { version: 1, records };
}

export function loadCachedReport(range: DateRange): ReportCacheRecord | null {
  return loadCache().records[reportCacheKey(range)] ?? null;
}

export function saveCachedReport(range: DateRange, data: ServerReportData): void {
  const cache = loadCache();
  const key = reportCacheKey(range);
  cache.records[key] = { savedAt: new Date().toISOString(), data };

  const entries = Object.entries(cache.records)
    .sort(([, a], [, b]) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, MAX_CACHED_REPORTS);

  writeStorage(REPORTS_CACHE_KEY, {
    version: 1,
    records: Object.fromEntries(entries),
  } satisfies StoredReportsCache);
}

/* ---------- Errors ---------- */

export function describeReportError(error: unknown): ReportErrorInfo {
  if (error instanceof ApiError) {
    if (error.kind === "offline") {
      return {
        kind: "offline",
        title: "Kamu sedang offline",
        message: "Perangkat tidak terhubung ke jaringan. Periksa koneksi lalu coba lagi.",
      };
    }

    if (error.kind === "network" || error.kind === "timeout") {
      return {
        kind: "unreachable",
        title: "Server tidak dapat dijangkau",
        message:
          error.kind === "timeout"
            ? "Server tidak merespons. Pastikan server berjalan, lalu coba lagi."
            : "Server KasirPro belum bisa dihubungi. Pastikan server berjalan, lalu coba lagi.",
      };
    }

    if (error.kind === "server") {
      return {
        kind: "server",
        title: "Server sedang bermasalah",
        message: "Server mengembalikan kesalahan saat memuat laporan. Coba lagi beberapa saat lagi.",
      };
    }

    return {
      kind: "unknown",
      title: "Laporan gagal dimuat",
      message: error.message || "Terjadi kesalahan saat memuat laporan. Coba lagi.",
    };
  }

  return {
    kind: "unknown",
    title: "Laporan gagal dimuat",
    message: "Terjadi kesalahan saat memuat laporan. Coba lagi.",
  };
}

/* ---------- CSV export ---------- */

export function defaultReportFilename(range: DateRange): string {
  const suffix = range.start === range.end ? range.start : `${range.start}_${range.end}`;
  return `kasirpro-laporan-${suffix}.csv`;
}

export type ReportCsvDownload = {
  filename: string;
  blob: Blob;
};

export async function fetchReportCsv(range: DateRange): Promise<ReportCsvDownload> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError("offline", "Perangkat sedang offline.");
  }

  const url = `${API_BASE_URL}/reports/export?${reportQuery(range)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "text/csv" },
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("timeout", "Server tidak merespons.");
    }
    throw new ApiError("network", "Server tidak dapat dijangkau.");
  }
  clearTimeout(timer);

  if (!response.ok) {
    const text = await response.text();
    let payload: unknown = null;
    try {
      payload = text !== "" ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }

    if (response.status >= 500 && payload === null) {
      throw new ApiError("network", "Server tidak dapat dijangkau. Pastikan backend berjalan.", {
        status: response.status,
      });
    }

    if (response.status >= 500) {
      throw new ApiError("server", "Server sedang bermasalah.", { status: response.status });
    }

    throw new ApiError("client", "Ekspor laporan ditolak server.", { status: response.status });
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = /filename="?([^";\r\n]+)"?/i.exec(disposition);
  const filename = match?.[1]?.trim() || defaultReportFilename(range);
  const blob = await response.blob();

  return { filename, blob };
}

export function downloadBlobFile(filename: string, blob: Blob): void {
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

/** Dipakai pengujian manual/unit untuk memastikan antrean lokal terbaca. */
export function loadQueuedTransactionsForRange(range: DateRange): TransactionDetail[] {
  return mapQueuedTransactionsInRange(loadSyncQueue(), range);
}

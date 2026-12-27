import { ApiError, API_BASE_URL, apiRequest } from "./api";
import {
  confirmSessionValid,
  getAuthToken,
  markSessionExpired,
  setDeviceDisabled,
} from "./auth-session";
import { getDeviceId } from "./device-identity";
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
  topProductsTotalCount: number;
  topProductsNetSales: number;
  previousDailyTrend: ReportDailyPoint[];
  previousMonthlyTrend: ReportMonthlyPoint[];
  comparisonUnavailable: boolean;
};

export type ReportPeriodData = ServerReportData & {
  dailySeries: ReportTrendPoint[];
  weeklySeries: ReportTrendPoint[];
  monthlySeries: ReportTrendPoint[];
  previousDailySeries: ReportTrendPoint[];
  previousWeeklySeries: ReportTrendPoint[];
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
  meta?: {
    count?: unknown;
    totals?: {
      count?: unknown;
      net_sales?: unknown;
    } | null;
  };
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

type TopProductsBundle = {
  products: ReportTopProduct[];
  totalCount: number;
  netSalesTotal: number;
};

async function fetchReportTopProducts(range: DateRange): Promise<TopProductsBundle> {
  const query = `${reportQuery(range)}&limit=10&sort=net_sales`;

  const response = await dedupe(`top-products:${query}`, () =>
    apiRequest<ApiReportTopProductsResponse>(`/reports/top-products?${query}`),
  );
  const products = mapTopProducts(response.data);
  const totals = response.meta?.totals;

  return {
    products,
    totalCount: finiteNumber(totals?.count, products.length),
    netSalesTotal: finiteNumber(
      totals?.net_sales,
      products.reduce((sum, product) => sum + product.netSales, 0),
    ),
  };
}

/**
 * Satu definisi "periode lalu" untuk semua mode grafik: rentang dengan panjang
 * hari yang sama, tepat sebelum tanggal mulai periode ini.
 */
export function previousPeriodRange(range: DateRange): DateRange {
  const days = Math.max(1, rangeDayCount(range));
  return {
    preset: "custom",
    start: shiftISODate(range.start, -days),
    end: shiftISODate(range.start, -1),
  };
}

export async function loadServerReport(range: DateRange): Promise<ServerReportData> {
  const prevRange = previousPeriodRange(range);

  const [current, products] = await Promise.all([
    fetchReportSummaryBundle(range),
    fetchReportTopProducts(range),
  ]);

  const previous = await fetchReportSummaryBundle(prevRange).catch(() => null);

  return {
    summary: current.summary,
    dailyTrend: current.dailyTrend,
    monthlyTrend: current.monthlyTrend,
    topProducts: products.products,
    topProductsTotalCount: products.totalCount,
    topProductsNetSales: products.netSalesTotal,
    previousDailyTrend: previous?.dailyTrend ?? [],
    previousMonthlyTrend: previous?.monthlyTrend ?? [],
    comparisonUnavailable: previous === null,
  };
}

/* ---------- Trend series ---------- */

const weekdayShortFormatter = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
const weekdayFullFormatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "short",
});
const dayMonthFormatter = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const dayMonthYearFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const monthShortFormatter = new Intl.DateTimeFormat("id-ID", { month: "short" });
const monthLongFormatter = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" });

export const WEEKLY_MODE_MIN_DAYS = 14;
export const MONTHLY_MODE_MIN_DAYS = 28;

function dailyPoint(date: Date, value: number): ReportTrendPoint {
  return {
    label: weekdayShortFormatter.format(date),
    fullLabel: weekdayFullFormatter.format(date),
    value,
  };
}

function weeklyPoint(start: Date, end: Date, value: number): ReportTrendPoint {
  const sameDay = start.getTime() === end.getTime();
  return {
    label: dayMonthFormatter.format(start),
    fullLabel: sameDay
      ? dayMonthYearFormatter.format(start)
      : `${dayMonthFormatter.format(start)} – ${dayMonthYearFormatter.format(end)}`,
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

  if (days <= 0) return [];

  const series: ReportTrendPoint[] = [];
  for (let index = 0; index < days; index += 1) {
    const iso = shiftISODate(range.start, index);
    series.push(dailyPoint(parseISODate(iso), byDate.get(iso) ?? 0));
  }
  return series;
}

/** Bucket 7 hari sejak awal periode; selalu satu titik per minggu. */
export function buildWeeklySeries(range: DateRange, rows: ReportDailyPoint[]): ReportTrendPoint[] {
  if (rows.length === 0) return [];

  const byDate = new Map(rows.map((row) => [row.date, row.total]));
  const days = rangeDayCount(range);

  if (days <= 0) return [];

  const series: ReportTrendPoint[] = [];
  for (let offset = 0; offset < days; offset += 7) {
    const span = Math.min(7, days - offset);
    let value = 0;
    for (let day = 0; day < span; day += 1) {
      value += byDate.get(shiftISODate(range.start, offset + day)) ?? 0;
    }
    const bucketStart = shiftISODate(range.start, offset);
    const bucketEnd = shiftISODate(range.start, offset + span - 1);
    series.push(weeklyPoint(parseISODate(bucketStart), parseISODate(bucketEnd), value));
  }

  return series;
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
  let topProductsTotalCount = serverData.topProductsTotalCount;
  let topProductsNetSales = serverData.topProductsNetSales;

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
        topProductsTotalCount += 1;
      }

      existing.qty += line.qty;
      existing.grossSales += line.grossAmount;
      existing.discountTotal += line.discountAmount;
      existing.netSales += line.subtotal;
      topProductsNetSales += line.subtotal;
    }
  }

  topProducts.sort((a, b) => b.netSales - a.netSales);

  const dailyTrend = [...dailyRows.values()].sort((a, b) => a.date.localeCompare(b.date));
  const monthlyTrend = [...monthlyRows.values()].sort((a, b) => a.period.localeCompare(b.period));
  const prevRange = previousPeriodRange(range);
  const previousDailySeries = buildDailySeries(prevRange, serverData.previousDailyTrend);
  const previousWeeklySeries = buildWeeklySeries(prevRange, serverData.previousDailyTrend);
  const previousMonthlySeries = buildMonthlySeries(prevRange, serverData.previousMonthlyTrend);

  return {
    summary,
    dailyTrend,
    monthlyTrend,
    topProducts,
    topProductsTotalCount: Math.max(topProductsTotalCount, topProducts.length),
    topProductsNetSales,
    previousDailyTrend: serverData.previousDailyTrend,
    previousMonthlyTrend: serverData.previousMonthlyTrend,
    comparisonUnavailable: serverData.comparisonUnavailable,
    dailySeries: buildDailySeries(range, dailyTrend),
    weeklySeries: buildWeeklySeries(range, dailyTrend),
    monthlySeries: buildMonthlySeries(range, monthlyTrend),
    previousDailySeries,
    previousWeeklySeries,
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
  const record = loadCache().records[reportCacheKey(range)];
  if (!record) return null;

  // Cache lama (sebelum field total & status pembanding ada) tetap bisa dibaca.
  const data = record.data as Partial<ServerReportData> & ServerReportData;
  const fallbackNetSales = data.topProducts.reduce((sum, product) => sum + product.netSales, 0);

  return {
    ...record,
    data: {
      ...data,
      topProductsTotalCount: data.topProductsTotalCount ?? data.topProducts.length,
      topProductsNetSales: data.topProductsNetSales ?? fallbackNetSales,
      comparisonUnavailable: data.comparisonUnavailable ?? false,
    },
  };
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
            : "Server KasirFlow belum bisa dihubungi. Pastikan server berjalan, lalu coba lagi.",
      };
    }

    if (error.kind === "server") {
      return {
        kind: "server",
        title: "Server sedang bermasalah",
        message: "Server mengembalikan kesalahan saat memuat laporan. Coba lagi beberapa saat lagi.",
      };
    }

    if (error.kind === "unauthorized") {
      return {
        kind: "unknown",
        title: "Sesi berakhir",
        message: "Silakan masuk lagi untuk membuka laporan dan mengekspornya.",
      };
    }

    if (error.kind === "device_disabled") {
      return {
        kind: "unknown",
        title: "Perangkat dinonaktifkan",
        message: "Perangkat ini dinonaktifkan pemilik. Hubungi pemilik untuk mengaktifkannya kembali.",
      };
    }

    if (error.kind === "forbidden") {
      return {
        kind: "unknown",
        title: "Akses ditolak",
        message: "Akun ini tidak memiliki izin untuk mengakses laporan.",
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
  return `kasirflow-laporan-${suffix}.csv`;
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
  const token = getAuthToken();
  const deviceId = getDeviceId();

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "text/csv",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(deviceId ? { "X-Device-Id": deviceId } : {}),
      },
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

    const payloadCode =
      payload && typeof payload === "object" && typeof (payload as { code?: unknown }).code === "string"
        ? (payload as { code: string }).code
        : null;

    if (response.status === 423 && payloadCode === "device_disabled") {
      setDeviceDisabled(true);
      throw new ApiError("device_disabled", "Perangkat dinonaktifkan, hubungi pemilik.", {
        status: response.status,
      });
    }

    if (response.status === 401) {
      if (token === getAuthToken()) markSessionExpired();
      throw new ApiError("unauthorized", "Sesi berakhir. Silakan masuk lagi.", {
        status: response.status,
      });
    }

    if (response.status === 403) {
      throw new ApiError("forbidden", "Anda tidak memiliki izin untuk mengunduh laporan.", {
        status: response.status,
      });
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

  confirmSessionValid(token);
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

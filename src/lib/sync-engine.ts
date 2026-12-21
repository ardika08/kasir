import {
  ApiError,
  getStoreId,
  syncPull,
  syncPush,
  type ApiOpenBill,
  type ApiProduct,
  type SyncPushOpenBill,
  type SyncPushRequest,
  type SyncPushTransaction,
} from "./api";
import {
  applyPulledCatalog,
  isUuid,
  resolveBackendProductId,
  type PendingStockItem,
} from "./catalog";
import {
  applyPulledOpenBills,
  ensureOpenBillsQueued,
  markOpenBillSynced,
} from "./open-bills";
import {
  loadSyncQueue,
  markSyncItemFailed,
  removeSyncItem,
  type SyncQueueItem,
} from "./sync-queue";
import { getAuthStoreId, getAuthToken, isReauthRequired } from "./auth-session";

const SYNC_INTERVAL_MS = 15_000;
const INITIAL_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 30_000;

let inFlight: Promise<void> | null = null;
let retryTimer: number | null = null;
let intervalTimer: number | null = null;
let backoffMs = INITIAL_BACKOFF_MS;
let cleanupListeners: (() => void) | null = null;
let engineUsers = 0;

function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function clearRetryTimer(): void {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function scheduleRetry(): void {
  if (typeof window === "undefined") return;
  if (retryTimer !== null) return;
  if (!isOnline()) return;

  const delay = backoffMs;
  backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    void runSyncCycle();
  }, delay);
}

function hasRetryablePending(): boolean {
  return loadSyncQueue().some((item) => item.status !== "failed");
}

export function stableUuidFromString(input: string): string {
  // UUID deterministik untuk item antrean lama yang belum menyimpan id transaksi.
  let hash = 2166136261;
  const bytes: number[] = [];
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i) + round;
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    bytes.push((hash >>> 24) & 0xff, (hash >>> 16) & 0xff, (hash >>> 8) & 0xff, hash & 0xff);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

type QueuedItem = {
  productId?: unknown;
  qty?: unknown;
  price?: unknown;
  unitName?: unknown;
  discount?: { type?: unknown; value?: unknown } | null;
};

type QueuedPayload = {
  id?: unknown;
  number?: unknown;
  method?: unknown;
  total?: unknown;
  cashReceived?: unknown;
  change?: unknown;
  paidAt?: unknown;
  items?: unknown;
  orderDiscount?: { type?: unknown; value?: unknown } | null;
  customerName?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  openBillId?: unknown;
  cashierName?: unknown;
};

function normalizeDiscount(
  value: { type?: unknown; value?: unknown } | null | undefined,
): { type: string; value: number } | undefined {
  if (!value || typeof value !== "object") return undefined;
  if (typeof value.type !== "string" || value.type === "") return undefined;
  const amount = Number(value.value);
  if (!Number.isFinite(amount) || amount < 0) return undefined;
  return { type: value.type, value: amount };
}

/**
 * ID transaksi yang dipakai backend untuk item antrean. Dipakai juga oleh
 * halaman detail/struk agar tautan transaksi lokal cocok dengan hasil sinkron.
 */
export function resolveQueuedTransactionId(item: SyncQueueItem): string {
  const payload = (item.payload ?? {}) as QueuedPayload;
  if (typeof payload.id === "string" && isUuid(payload.id)) return payload.id;
  if (isUuid(item.id)) return item.id;
  return stableUuidFromString(item.id);
}

function toBackendTransaction(item: SyncQueueItem): SyncPushTransaction {
  const payload = (item.payload ?? {}) as QueuedPayload;
  const transactionId = resolveQueuedTransactionId(item);

  const rawItems = Array.isArray(payload.items) ? (payload.items as QueuedItem[]) : [];
  const items = rawItems.map((line) => {
    const discount = normalizeDiscount(line.discount);
    const unitName = typeof line.unitName === "string" && line.unitName.trim() !== ""
      ? line.unitName.trim().slice(0, 32)
      : undefined;
    return {
      product_id: resolveBackendProductId(String(line.productId ?? "")),
      qty: Number(line.qty ?? 0),
      unit_price: Number(line.price ?? 0),
      ...(unitName ? { unit_name: unitName } : {}),
      ...(discount ? { discount } : {}),
    };
  });

  const method = String(payload.method ?? "cash");
  const total = Number(payload.total ?? 0);
  const isCash = method === "cash";
  const cashReceived = Number(payload.cashReceived ?? total);
  const change = Number(payload.change ?? 0);
  const orderDiscount = normalizeDiscount(payload.orderDiscount);
  const openBillId =
    typeof payload.openBillId === "string" && isUuid(payload.openBillId)
      ? payload.openBillId
      : undefined;
  const customerName =
    typeof payload.customerName === "string" && payload.customerName.trim() !== ""
      ? payload.customerName.trim().slice(0, 120)
      : undefined;

  const cashierName =
    typeof payload.cashierName === "string" && payload.cashierName.trim() !== ""
      ? payload.cashierName.trim().slice(0, 100)
      : undefined;

  const transaction: SyncPushTransaction = {
    id: transactionId,
    ...(cashierName ? { cashier_name: cashierName } : {}),
    ...(openBillId ? { open_bill_id: openBillId } : {}),
    ...(typeof payload.number === "string" && payload.number.trim() !== ""
      ? { transaction_number: payload.number.trim() }
      : {}),
    ...(typeof payload.paidAt === "string" && payload.paidAt !== ""
      ? { occurred_at: payload.paidAt }
      : {}),
    ...(customerName ? { customer_name: customerName } : {}),
    source: openBillId ? "open_bill" : "pos",
    items,
    payments: [
      {
        method: method as "cash" | "qris" | "transfer" | "card",
        amount: total,
        ...(isCash
          ? {
              tendered_amount: Math.max(total, cashReceived),
              change_amount: Math.max(0, change),
            }
          : {}),
      },
    ],
    ...(orderDiscount ? { order_discount: orderDiscount } : {}),
  };

  return transaction;
}

function toBackendOpenBill(item: SyncQueueItem): SyncPushOpenBill {
  const payload = (item.payload ?? {}) as QueuedPayload;
  if (typeof payload.id !== "string" || !isUuid(payload.id)) {
    throw new Error("ID Open Bill tidak valid.");
  }

  const rawItems = Array.isArray(payload.items) ? (payload.items as QueuedItem[]) : [];
  const items = rawItems.map((line) => {
    const discount = normalizeDiscount(line.discount);
    return {
      product_id: resolveBackendProductId(String(line.productId ?? "")),
      qty: Number(line.qty ?? 0),
      ...(discount ? { discount } : {}),
    };
  });

  if (items.length === 0) {
    throw new Error("Open Bill tidak memiliki item.");
  }

  const customerName =
    typeof payload.customerName === "string" && payload.customerName.trim() !== ""
      ? payload.customerName.trim().slice(0, 120)
      : null;
  const orderDiscount = normalizeDiscount(payload.orderDiscount);

  return {
    id: payload.id,
    customer_name: customerName,
    items,
    ...(orderDiscount ? { order_discount: orderDiscount } : {}),
  };
}

function buildPushRequest(item: SyncQueueItem): SyncPushRequest {
  if (item.type === "open_bill_upsert") {
    return {
      store_id: getStoreId(),
      open_bills: [toBackendOpenBill(item)],
    };
  }

  if (item.type === "open_bill_delete") {
    const payload = (item.payload ?? {}) as QueuedPayload;
    if (typeof payload.id !== "string" || !isUuid(payload.id)) {
      throw new Error("ID Open Bill tidak valid.");
    }
    return {
      store_id: getStoreId(),
      deleted_open_bills: [payload.id],
    };
  }

  return {
    store_id: getStoreId(),
    transactions: [toBackendTransaction(item)],
  };
}

function collectPendingStockItems(): PendingStockItem[] {
  const result: PendingStockItem[] = [];

  for (const item of loadSyncQueue()) {
    if (item.type !== "transaction" || item.status === "failed") continue;
    const payload = (item.payload ?? {}) as QueuedPayload;
    const lines = Array.isArray(payload.items) ? (payload.items as QueuedItem[]) : [];
    for (const line of lines) {
      if (typeof line.productId !== "string") continue;
      const qty = Number(line.qty);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      result.push({ productId: line.productId, qty });
    }
  }

  return result;
}

function newerServerBill(previous: ApiOpenBill, next: ApiOpenBill): ApiOpenBill {
  const previousTime = Date.parse(previous.updated_at ?? previous.created_at ?? "");
  const nextTime = Date.parse(next.updated_at ?? next.created_at ?? "");
  if (!Number.isFinite(previousTime)) return next;
  if (!Number.isFinite(nextTime)) return previous;
  return nextTime >= previousTime ? next : previous;
}

/** Akun toko lain bisa masuk saat permintaan masih berjalan; jangan campur datanya. */
function assertSameStore(storeId: string | null): void {
  if (getAuthStoreId() !== storeId) {
    throw new ApiError("unauthorized", "Akun toko berganti saat sinkron berjalan.");
  }
}

async function pullCatalog(): Promise<void> {
  const sessionStoreId = getAuthStoreId();
  const products = new Map<string, ApiProduct>();
  const openBills = new Map<string, ApiOpenBill>();
  let since: string | undefined;
  let pages = 0;

  while (pages < 10) {
    const response = await syncPull({
      store_id: getStoreId(),
      since,
      limit: 200,
    });
    assertSameStore(sessionStoreId);

    for (const product of response.data.products ?? []) {
      if (product?.id && !products.has(product.id)) {
        products.set(product.id, product);
      }
    }

    for (const bill of response.data.open_bills ?? []) {
      if (!bill || typeof bill.id !== "string") continue;
      const previous = openBills.get(bill.id);
      openBills.set(bill.id, previous ? newerServerBill(previous, bill) : bill);
    }

    pages += 1;
    if (!response.meta.has_more) break;
    const nextCursor = response.meta.next_cursor ?? undefined;
    if (!nextCursor || nextCursor === since) break;
    since = nextCursor;
  }

  applyPulledCatalog([...products.values()], collectPendingStockItems());
  applyPulledOpenBills([...openBills.values()]);
}

function validationMessage(error: ApiError): string {
  const firstError = Object.values(error.errors)[0]?.[0];
  return firstError ?? error.message;
}

async function pushQueue(): Promise<boolean> {
  let pushedAny = false;
  const sessionStoreId = getAuthStoreId();
  const items = loadSyncQueue().filter((item) => item.status !== "failed");

  for (const item of items) {
    let request: SyncPushRequest;
    try {
      request = buildPushRequest(item);
    } catch (error) {
      markSyncItemFailed(item.id, error instanceof Error ? error.message : "Payload tidak valid.");
      continue;
    }

    try {
      await syncPush(request);
      assertSameStore(sessionStoreId);
      removeSyncItem(item.id);
      if (item.type === "open_bill_upsert") {
        const payload = (item.payload ?? {}) as QueuedPayload;
        if (typeof payload.id === "string") {
          const expectedUpdatedAt =
            typeof payload.updatedAt === "string" ? payload.updatedAt : undefined;
          markOpenBillSynced(payload.id, expectedUpdatedAt);
        }
      }
      pushedAny = true;
      backoffMs = INITIAL_BACKOFF_MS;
    } catch (error) {
      assertSameStore(sessionStoreId);
      if (error instanceof ApiError && error.kind === "validation") {
        markSyncItemFailed(item.id, validationMessage(error));
        continue;
      }
      // 401/403 bukan kesalahan validasi data: item tetap pending,
      // antrean tidak dihapus, dan sinkron dihentikan sementara.
      throw error;
    }
  }

  return pushedAny;
}

async function runSyncCycle(): Promise<void> {
  if (inFlight) return inFlight;
  if (!isOnline()) return;
  if (!getAuthToken() || isReauthRequired()) return;

  inFlight = (async () => {
    let pullError: unknown = null;

    try {
      ensureOpenBillsQueued();

      try {
        await pullCatalog();
      } catch (error) {
        pullError = error;
      }

      let pushed = false;
      try {
        pushed = await pushQueue();
      } catch (error) {
        throw error;
      }

      if (pushed) {
        try {
          await pullCatalog();
        } catch {
          // Push sudah sukses; katalog & Open Bill akan disegarkan pada siklus berikutnya.
        }
      }

      if (pullError && !(pullError instanceof ApiError && pullError.kind === "validation")) {
        throw pullError;
      }

      backoffMs = INITIAL_BACKOFF_MS;
    } catch (error) {
      const authStopped =
        error instanceof ApiError &&
        (error.kind === "unauthorized" || error.kind === "forbidden");
      if (!authStopped && !isReauthRequired()) {
        scheduleRetry();
      }
    } finally {
      inFlight = null;
      if (
        retryTimer === null &&
        isOnline() &&
        !isReauthRequired() &&
        hasRetryablePending()
      ) {
        scheduleRetry();
      }
    }
  })();

  return inFlight;
}

/** Jalankan sinkronisasi segera (mis. setelah transaksi baru masuk antrean). */
export function triggerSync(): void {
  if (typeof window === "undefined" || !isOnline()) return;
  if (isReauthRequired()) return;
  clearRetryTimer();
  void runSyncCycle();
}

/**
 * Lanjutkan sinkronisasi setelah pengguna berhasil masuk lagi.
 * Antrean lama tetap utuh dan langsung dikirim dengan token baru.
 */
export function resumeSyncAfterLogin(): void {
  if (typeof window === "undefined") return;
  backoffMs = INITIAL_BACKOFF_MS;
  clearRetryTimer();
  if (isOnline()) {
    void runSyncCycle();
  }
}

/** Hentikan siklus dan timer (dipakai saat keluar akun). */
export function stopSyncEngineTimers(): void {
  if (typeof window === "undefined") return;
  clearRetryTimer();
  if (intervalTimer !== null) {
    window.clearInterval(intervalTimer);
    intervalTimer = null;
  }
}

/** Mulai sinkron latar belakang: saat online, interval, dan retry/backoff. */
export function startSyncEngine(): () => void {
  if (typeof window === "undefined") return () => undefined;

  engineUsers += 1;
  if (engineUsers > 1) {
    return () => {
      engineUsers -= 1;
    };
  }

  const handleOnline = () => {
    backoffMs = INITIAL_BACKOFF_MS;
    clearRetryTimer();
    void runSyncCycle();
  };
  const handleOffline = () => {
    clearRetryTimer();
  };

  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);
  cleanupListeners = () => {
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
  };

  intervalTimer = window.setInterval(() => {
    void runSyncCycle();
  }, SYNC_INTERVAL_MS);

  void runSyncCycle();

  return () => {
    engineUsers = Math.max(0, engineUsers - 1);
    if (engineUsers > 0) return;

    cleanupListeners?.();
    cleanupListeners = null;
    clearRetryTimer();
    if (intervalTimer !== null) {
      window.clearInterval(intervalTimer);
      intervalTimer = null;
    }
    backoffMs = INITIAL_BACKOFF_MS;
  };
}

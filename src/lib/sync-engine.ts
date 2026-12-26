import {
  ApiError,
  syncPull,
  syncPush,
  type ApiCategory,
  type ApiModifierGroup,
  type ApiOpenBill,
  type ApiProduct,
  type ApiSupplier,
  type ApiUnit,
  type SyncPushCategory,
  type SyncPushModifierGroup,
  type SyncPushOpenBill,
  type SyncPushProduct,
  type SyncPushRequest,
  type SyncPushSupplier,
  type SyncPushUnit,
  type SyncPushTransaction,
} from "./api";
import { LEGACY_CATEGORY_NAMES, normalizeCategoryName } from "../data/categories";
import {
  applyPulledCatalog,
  applyPulledCategories,
  applyPulledSuppliers,
  applyPulledUnits,
  emptyPendingCatalogState,
  isLegacyCategoryRef,
  isUuid,
  resolveBackendCategoryId,
  resolveBackendProductId,
  resolveBackendSupplierId,
  resolveBackendUnitId,
  type PendingCatalogState,
} from "./catalog";
import { stableUuidFromString } from "./uuid";
import { sanitizeModifiers, toApiModifiers } from "./modifiers";
import { applyPulledModifierGroups } from "./modifier-storage";
import { upgradeLegacyCategories } from "./category-upgrade";
import {
  isCategoryServerReady,
  isLegacyCategoryUpgradeDone,
  loadCategories,
  markLegacyCategoryUpgradeDone,
  setCategoryServerReady,
} from "./category-storage";
import {
  applyPulledOpenBills,
  ensureOpenBillsQueued,
  markOpenBillSynced,
} from "./open-bills";
import {
  loadSyncQueue,
  markSyncItemFailed,
  addFailedModifierGroup,
  computeQueueHolds,
  failedModifierGroupIndex,
  modifierGroupIdOf,
  queueBillId,
  removeOlderFailedModifierGroupUpserts,
  removeSyncItem,
  type QueueHold,
  type SyncQueueItem,
} from "./sync-queue";
import {
  getAuthStoreId,
  getAuthToken,
  isDeviceDisabled,
  isReauthRequired,
  loadAuthSession,
} from "./auth-session";

const SYNC_INTERVAL_MS = 15_000;
const INITIAL_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 30_000;

let inFlight: Promise<void> | null = null;
let retryTimer: number | null = null;
let intervalTimer: number | null = null;
let backoffMs = INITIAL_BACKOFF_MS;
let blockedUntil = 0;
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

const MAX_RETRY_AFTER_MS = 15 * 60_000;

function retryAfterDelayMs(error: unknown): number | null {
  if (
    error instanceof ApiError &&
    error.kind === "rate_limited" &&
    error.retryAfter !== null &&
    error.retryAfter > 0
  ) {
    return Math.min(error.retryAfter * 1000, MAX_RETRY_AFTER_MS);
  }
  return null;
}

function scheduleRetry(explicitDelayMs?: number): void {
  if (typeof window === "undefined") return;
  if (retryTimer !== null) return;
  if (!isOnline()) return;

  const delay = explicitDelayMs ?? backoffMs;
  if (explicitDelayMs === undefined) {
    backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
  }
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    blockedUntil = 0;
    void runSyncCycle();
  }, delay);
}

/** Jalankan siklus sekarang, atau jadwalkan ulang bila masih dalam masa Retry-After. */
function requestSyncRun(): void {
  if (typeof window === "undefined") return;
  const wait = blockedUntil - Date.now();
  if (wait > 0) {
    if (retryTimer === null && isOnline()) scheduleRetry(wait);
    return;
  }
  clearRetryTimer();
  void runSyncCycle();
}

function isCategoryWaiting(item: SyncQueueItem): boolean {
  return (
    (item.type === "category_upsert" || item.type === "category_delete") &&
    !isCategoryServerReady()
  );
}

function queueHolds(queue: SyncQueueItem[]): Map<string, QueueHold> {
  const pending = queue.filter((item) => item.status !== "failed");
  return computeQueueHolds(pending, failedModifierGroupIndex(queue));
}

/**
 * Masih ada item yang benar-benar bisa dikirim sekarang? Item yang tertahan
 * (menunggu grup topping gagal / FIFO Open Bill / migrasi kategori) tidak
 * memicu polling cepat; cukup dicoba lagi pada interval normal atau pemicu lain.
 */
function hasRetryablePending(): boolean {
  const queue = loadSyncQueue();
  const pending = queue.filter((item) => item.status !== "failed");
  if (pending.length === 0) return false;
  const holds = queueHolds(queue);
  return pending.some((item) => !holds.has(item.id) && !isCategoryWaiting(item));
}

/** Masih ada item yang tertahan (menunggu grup gagal, FIFO Open Bill, atau kategori)? */
function hasHeldPending(): boolean {
  const queue = loadSyncQueue();
  const pending = queue.filter((item) => item.status !== "failed");
  if (pending.length === 0) return false;
  const holds = queueHolds(queue);
  return pending.some((item) => holds.has(item.id) || isCategoryWaiting(item));
}

export { stableUuidFromString };

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

type QueuedItem = {
  productId?: unknown;
  qty?: unknown;
  /** Harga DASAR per unit (tanpa pilihan), sesuai kontrak `unit_price`. */
  price?: unknown;
  unitName?: unknown;
  discount?: { type?: unknown; value?: unknown } | null;
  /** Snapshot pilihan [{groupId, groupName, optionId, optionName, price}]. */
  modifiers?: unknown;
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
  orderId?: unknown;
  cashierName?: unknown;
};

export type QueuedPaymentPart = {
  method: "cash" | "qris" | "transfer" | "card";
  amount: number;
  tenderedAmount: number | null;
  changeAmount: number;
};

const QUEUED_PAYMENT_METHODS = ["cash", "qris", "transfer", "card"] as const;

/**
 * Rincian pembayaran split di antrean (`payload.payments`). Mengembalikan null
 * bila tidak ada atau tidak utuh, supaya pemanggil memakai format lama
 * (satu metode: `method`/`total`/`cashReceived`/`change`).
 */
export function readQueuedPayments(payload: unknown): QueuedPaymentPart[] | null {
  const raw = asRecord(payload).payments;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 5) return null;

  const parts: QueuedPaymentPart[] = [];
  for (const entry of raw) {
    const record = asRecord(entry);
    const method = QUEUED_PAYMENT_METHODS.find((option) => option === record.method);
    const amount = Number(record.amount);
    if (!method || !Number.isFinite(amount) || amount < 0) return null;
    if (parts.some((part) => part.method === method)) return null;

    if (method === "cash") {
      const tendered = Number(record.tenderedAmount ?? amount);
      const safeTendered = Number.isFinite(tendered) ? Math.max(amount, tendered) : amount;
      parts.push({
        method,
        amount,
        tenderedAmount: safeTendered,
        changeAmount: Math.max(0, safeTendered - amount),
      });
    } else {
      parts.push({ method, amount, tenderedAmount: null, changeAmount: 0 });
    }
  }

  return parts;
}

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
    const modifiers = toApiModifiers(sanitizeModifiers(line.modifiers));
    return {
      product_id: resolveBackendProductId(String(line.productId ?? "")),
      qty: Number(line.qty ?? 0),
      unit_price: Number(line.price ?? 0),
      ...(unitName ? { unit_name: unitName } : {}),
      ...(discount ? { discount } : {}),
      // Selalu kirim key `modifiers` ([] = tanpa pilihan); item tanpa key dianggap klien lama.
      modifiers,
    };
  });

  const method = String(payload.method ?? "cash");
  const total = Number(payload.total ?? 0);
  const isCash = method === "cash";
  const cashReceived = Number(payload.cashReceived ?? total);
  const change = Number(payload.change ?? 0);
  // Rincian per metode (split) bila ada; antrean lama tetap memakai satu metode.
  const splitPayments = readQueuedPayments(payload);
  const orderDiscount = normalizeDiscount(payload.orderDiscount);
  const openBillId =
    typeof payload.openBillId === "string" && isUuid(payload.openBillId)
      ? payload.openBillId
      : undefined;
  const orderId =
    typeof payload.orderId === "string" && isUuid(payload.orderId)
      ? payload.orderId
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
    ...(orderId ? { order_id: orderId } : {}),
    ...(typeof payload.number === "string" && payload.number.trim() !== ""
      ? { transaction_number: payload.number.trim() }
      : {}),
    ...(typeof payload.paidAt === "string" && payload.paidAt !== ""
      ? { occurred_at: payload.paidAt }
      : {}),
    ...(customerName ? { customer_name: customerName } : {}),
    source: orderId ? "wa_order" : openBillId ? "open_bill" : "pos",
    items,
    payments: splitPayments
      ? splitPayments.map((part) => ({
          method: part.method,
          amount: part.amount,
          ...(part.method === "cash" && part.tenderedAmount !== null
            ? { tendered_amount: part.tenderedAmount, change_amount: part.changeAmount }
            : {}),
        }))
      : [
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
    const modifiers = toApiModifiers(sanitizeModifiers(line.modifiers));
    // Harga DASAR snapshot yang dipakai menghitung total bill di perangkat (bukan
    // harga katalog terkini), agar total lokal = total server. Antrean lama tanpa
    // `price` tidak mengirim unit_price (server memakai snapshot/harga produk).
    const price = Number(line.price);
    return {
      product_id: resolveBackendProductId(String(line.productId ?? "")),
      qty: Number(line.qty ?? 0),
      ...(Number.isFinite(price) && price >= 0 && line.price !== undefined && line.price !== null
        ? { unit_price: price }
        : {}),
      ...(discount ? { discount } : {}),
      // Selalu kirim key `modifiers` ([] = tanpa pilihan); item tanpa key dianggap klien lama.
      modifiers,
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

function resolveDeleteBackendId(
  payload: Record<string, unknown>,
  localId: string,
  kind: "category" | "unit" | "supplier" | "product",
): string {
  if (kind === "category") {
    const mapped = resolveBackendCategoryId(localId);
    const stored = asString(payload.backendId);
    return mapped || (isUuid(stored) ? stored : mapped);
  }
  if (kind === "unit") {
    const mapped = resolveBackendUnitId(localId);
    const stored = asString(payload.backendId);
    return mapped || (isUuid(stored) ? stored : mapped);
  }
  if (kind === "supplier") {
    const mapped = resolveBackendSupplierId(localId);
    const stored = asString(payload.backendId);
    return mapped || (isUuid(stored) ? stored : mapped);
  }
  const mapped = resolveBackendProductId(localId);
  const stored = asString(payload.backendId);
  return mapped || (isUuid(stored) ? stored : mapped);
}

function toBackendCategory(item: SyncQueueItem): SyncPushCategory {
  const payload = asRecord(item.payload);
  const category = asRecord(payload.category ?? payload);
  const localId = asString(category.id);
  if (!localId) throw new Error("ID kategori tidak valid.");
  const sortOrder = Math.max(0, Math.round(asNumber(category.sortOrder)));
  return {
    id: resolveBackendCategoryId(localId),
    name: asString(category.name).trim(),
    sort_order: sortOrder,
  };
}

/**
 * Kategori produk untuk dikirim. Id kategori toko -> category_id. Id teks lama
 * (mis. "minuman") dipetakan ke kategori toko bernama sama bila ada; bila
 * belum ada, atau server belum mendukung kategori, dikirim sebagai teks agar
 * server/migrasi yang memindahkannya.
 */
function productCategoryFields(categoryRef: string): Pick<SyncPushProduct, "category_id" | "category"> {
  const ref = categoryRef.trim();
  if (ref === "" || ref === "all" || ref === "lainnya") {
    return isCategoryServerReady() ? { category_id: null } : { category: null };
  }

  const categories = loadCategories();
  const known = categories.find((category) => category.id === ref);
  const legacyName = isLegacyCategoryRef(ref) && !known ? LEGACY_CATEGORY_NAMES[ref.toLowerCase()] ?? ref : null;
  const byName = legacyName
    ? categories.find((category) => normalizeCategoryName(category.name) === normalizeCategoryName(legacyName))
    : undefined;
  const target = known ?? byName;

  if (!isCategoryServerReady()) {
    return { category: (target?.name ?? legacyName ?? ref).slice(0, 40) };
  }

  if (target) return { category_id: resolveBackendCategoryId(target.id) };
  if (isUuid(ref)) return { category_id: ref };
  return { category: (legacyName ?? ref).slice(0, 40) };
}

function toBackendUnit(item: SyncQueueItem): SyncPushUnit {
  const payload = asRecord(item.payload);
  const unit = asRecord(payload.unit ?? payload);
  const localId = asString(unit.id);
  if (!localId) throw new Error("ID satuan tidak valid.");
  return {
    id: resolveBackendUnitId(localId),
    name: asString(unit.name).trim(),
    abbreviation: asString(unit.abbreviation).trim().toLowerCase(),
    is_default: Boolean(unit.isDefault),
  };
}

function toBackendSupplier(item: SyncQueueItem): SyncPushSupplier {
  const payload = asRecord(item.payload);
  const supplier = asRecord(payload.supplier ?? payload);
  const localId = asString(supplier.id);
  if (!localId) throw new Error("ID supplier tidak valid.");
  const contact = asString(supplier.contact).trim();
  const notes = asString(supplier.notes).trim();
  return {
    id: resolveBackendSupplierId(localId),
    name: asString(supplier.name).trim(),
    contact: contact === "" ? null : contact,
    notes: notes === "" ? null : notes,
  };
}

function toBackendProduct(item: SyncQueueItem) {
  const payload = asRecord(item.payload);
  const product = asRecord(payload.product ?? payload);
  const localId = asString(product.id);
  if (!localId) throw new Error("ID produk tidak valid.");

  const unitRef = asString(product.unitId) || asString(product.unit);
  const supplierRef = asString(product.supplierId);

  const body: SyncPushProduct = {
    id: resolveBackendProductId(localId),
    name: asString(product.name).trim(),
    sku: asString(product.sku).trim() || null,
    barcode: asString(product.barcode).trim() || null,
    unit_id: unitRef ? resolveBackendUnitId(unitRef) : null,
    ...productCategoryFields(asString(product.categoryId)),
    supplier_id: supplierRef ? resolveBackendSupplierId(supplierRef) : null,
    price: asNumber(product.price),
    cost_price: asNumber(product.costPrice),
    min_stock: Math.max(0, Math.round(asNumber(product.minStock))),
    // Foto hanya diubah lewat endpoint foto; push produk tidak menyentuh image_url.
    is_active: product.isActive !== false,
  };

  if (Boolean(payload.isNew)) {
    body.stock = Math.max(0, asNumber(product.stock));
  }

  // Antrean lama tanpa daftar grup: jangan ubah grup pilihan produk di server.
  if (Array.isArray(product.modifierGroupIds)) {
    body.modifier_group_ids = product.modifierGroupIds
      .filter((id): id is string => typeof id === "string" && isUuid(id))
      .slice(0, 20);
  }

  return body;
}

function toBackendModifierGroup(item: SyncQueueItem): SyncPushModifierGroup {
  const payload = asRecord(item.payload);
  const group = asRecord(payload.group ?? payload);
  const id = asString(group.id);
  if (!isUuid(id)) throw new Error("ID grup topping tidak valid.");
  if (payload.orderOnly === true) {
    // Upsert khusus urutan: hanya id + sort_order; server tidak menyentuh nama/opsi.
    return {
      id,
      sort_order: Math.max(0, Math.round(asNumber(group.sortOrder))),
    };
  }
  const maxSelect = Math.max(1, Math.round(asNumber(group.maxSelect) || 1));
  const rawOptions = Array.isArray(group.options) ? group.options : [];
  const body: SyncPushModifierGroup = {
    id,
    name: asString(group.name).trim(),
    min_select: Math.min(maxSelect, Math.max(0, Math.round(asNumber(group.minSelect)))),
    max_select: maxSelect,
    sort_order: Math.max(0, Math.round(asNumber(group.sortOrder))),
    options: rawOptions.map((raw, index) => {
      const option = asRecord(raw);
      const optionId = asString(option.id);
      if (!isUuid(optionId)) throw new Error("ID opsi topping tidak valid.");
      return {
        id: optionId,
        name: asString(option.name).trim(),
        price: Math.max(0, Math.round(asNumber(option.price))),
        // Absen = server mempertahankan status opsi lama (opsi baru: tersedia).
        ...(typeof option.isAvailable === "boolean" ? { is_available: option.isAvailable } : {}),
        sort_order: Math.max(0, Math.round(asNumber(option.sortOrder))) || index + 1,
      };
    }),
  };
  if (Array.isArray(group.productIds)) {
    body.product_ids = [
      ...new Set(
        group.productIds
          .filter((ref): ref is string => typeof ref === "string" && ref !== "")
          .map((ref) => resolveBackendProductId(ref)),
      ),
    ];
  }
  return body;
}

function toBackendStockMovement(item: SyncQueueItem) {
  const payload = asRecord(item.payload);
  const localProductId = asString(payload.productId);
  if (!localProductId) throw new Error("Produk untuk pergerakan stok tidak valid.");

  const rawId = asString(payload.id);
  const movementId = isUuid(rawId) ? rawId : stableUuidFromString(`movement:${item.id}`);
  const type = asString(payload.type) === "restock" ? "restock" : "adjustment";
  const notes = asString(payload.notes).trim();
  const occurredAt = asString(payload.occurredAt);

  return {
    id: movementId,
    product_id: resolveBackendProductId(localProductId),
    type: type as "restock" | "adjustment",
    quantity: type === "restock" ? Math.abs(asNumber(payload.quantity)) : asNumber(payload.quantity),
    notes: notes === "" ? null : notes,
    ...(occurredAt !== "" ? { occurred_at: occurredAt } : {}),
  };
}

function buildPushRequest(item: SyncQueueItem): SyncPushRequest {
  const payload = asRecord(item.payload);

  switch (item.type) {
    case "open_bill_upsert":
      return {
        open_bills: [toBackendOpenBill(item)],
      };
    case "open_bill_delete": {
      const id = asString(payload.id);
      if (!isUuid(id)) {
        throw new Error("ID Open Bill tidak valid.");
      }
      return {
        deleted_open_bills: [id],
      };
    }
    case "category_upsert":
      return { categories: [toBackendCategory(item)] };
    case "category_delete": {
      const localId = asString(payload.id);
      if (!localId) throw new Error("ID kategori tidak valid.");
      return {
        deleted_categories: [resolveDeleteBackendId(payload, localId, "category")],
      };
    }
    case "unit_upsert":
      return { units: [toBackendUnit(item)] };
    case "unit_delete": {
      const localId = asString(payload.id);
      if (!localId) throw new Error("ID satuan tidak valid.");
      return {
        deleted_units: [resolveDeleteBackendId(payload, localId, "unit")],
      };
    }
    case "supplier_upsert":
      return { suppliers: [toBackendSupplier(item)] };
    case "supplier_delete": {
      const localId = asString(payload.id);
      if (!localId) throw new Error("ID supplier tidak valid.");
      return {
        deleted_suppliers: [resolveDeleteBackendId(payload, localId, "supplier")],
      };
    }
    case "product_upsert":
      return { products: [toBackendProduct(item)] };
    case "product_delete": {
      const localId = asString(payload.id);
      if (!localId) throw new Error("ID produk tidak valid.");
      return {
        deleted_products: [resolveDeleteBackendId(payload, localId, "product")],
      };
    }
    case "stock_movement":
      return { stock_movements: [toBackendStockMovement(item)] };
    case "modifier_group_upsert":
      return { modifier_groups: [toBackendModifierGroup(item)] };
    case "modifier_group_delete": {
      const id = asString(payload.id);
      if (!isUuid(id)) throw new Error("ID grup topping tidak valid.");
      return { deleted_modifier_groups: [id] };
    }
    default:
      return {
        transactions: [toBackendTransaction(item)],
      };
  }
}

function collectPendingCatalogState(): PendingCatalogState {
  const state = emptyPendingCatalogState();

  for (const item of loadSyncQueue()) {
    const payload = asRecord(item.payload);

    if (item.type === "transaction") {
      if (item.status === "failed") continue;
      const lines = Array.isArray(payload.items) ? (payload.items as QueuedItem[]) : [];
      for (const line of lines) {
        if (typeof line.productId !== "string") continue;
        const qty = Number(line.qty);
        if (!Number.isFinite(qty) || qty <= 0) continue;
        state.pendingSaleItems.push({ productId: line.productId, qty });
      }
      continue;
    }

    switch (item.type) {
      case "category_upsert": {
        const category = asRecord(payload.category ?? payload);
        const id = asString(category.id);
        if (id) state.pendingCategoryUpserts.add(id);
        break;
      }
      case "category_delete": {
        const id = asString(payload.id);
        if (id) state.pendingCategoryDeletes.add(id);
        const backendId = asString(payload.backendId);
        if (backendId) state.pendingCategoryDeletes.add(backendId);
        break;
      }
      case "unit_upsert": {
        const unit = asRecord(payload.unit ?? payload);
        const id = asString(unit.id);
        if (id) state.pendingUnitUpserts.add(id);
        break;
      }
      case "unit_delete": {
        const id = asString(payload.id);
        if (id) state.pendingUnitDeletes.add(id);
        const backendId = asString(payload.backendId);
        if (backendId) state.pendingUnitDeletes.add(backendId);
        const abbreviation = asString(payload.abbreviation).toLowerCase();
        if (abbreviation) state.pendingUnitDeletes.add(abbreviation);
        break;
      }
      case "supplier_upsert": {
        const supplier = asRecord(payload.supplier ?? payload);
        const id = asString(supplier.id);
        if (id) state.pendingSupplierUpserts.add(id);
        break;
      }
      case "supplier_delete": {
        const id = asString(payload.id);
        if (id) state.pendingSupplierDeletes.add(id);
        const backendId = asString(payload.backendId);
        if (backendId) state.pendingSupplierDeletes.add(backendId);
        const name = asString(payload.name).trim().toLowerCase();
        if (name) state.pendingSupplierDeletes.add(name);
        break;
      }
      case "product_upsert": {
        const product = asRecord(payload.product ?? payload);
        const id = asString(product.id);
        if (id) state.pendingProductUpserts.add(id);
        break;
      }
      case "product_delete": {
        const id = asString(payload.id);
        if (id) state.pendingProductDeletes.add(id);
        const backendId = asString(payload.backendId);
        if (backendId) state.pendingProductDeletes.add(backendId);
        const name = asString(payload.name).trim().toLowerCase();
        if (name) state.pendingProductDeletes.add(name);
        const barcode = asString(payload.barcode).trim();
        if (barcode) state.pendingProductDeletes.add(barcode);
        const sku = asString(payload.sku).trim();
        if (sku) state.pendingProductDeletes.add(sku);
        break;
      }
      case "modifier_group_upsert": {
        const group = asRecord(payload.group ?? payload);
        const id = asString(group.id);
        if (!id) break;
        state.pendingModifierGroupDeletes.delete(id);
        if (payload.orderOnly === true) {
          // Urutan gagal tidak ditahan: server boleh mengembalikan urutan resmi.
          if (item.status === "failed") break;
          // Urutan saja: opsi & keanggotaan tetap boleh diperbarui dari server.
          state.pendingModifierGroupOrders.set(id, Math.max(0, Math.round(asNumber(group.sortOrder))));
          break;
        }
        state.pendingModifierGroupUpserts.add(id);
        if (Array.isArray(group.productIds)) {
          state.pendingModifierMembership.set(
            id,
            new Set(group.productIds.filter((ref): ref is string => typeof ref === "string")),
          );
        }
        break;
      }
      case "modifier_group_delete": {
        const id = asString(payload.id);
        if (!id) break;
        state.pendingModifierGroupDeletes.add(id);
        state.pendingModifierGroupUpserts.delete(id);
        state.pendingModifierGroupOrders.delete(id);
        state.pendingModifierMembership.delete(id);
        break;
      }
      case "stock_movement": {
        const productId = asString(payload.productId);
        if (!productId) break;
        const quantity = asNumber(payload.quantity);
        const delta = asString(payload.type) === "restock" ? Math.abs(quantity) : quantity;
        state.pendingStockDeltas.push({ productId, delta });
        break;
      }
      default:
        break;
    }
  }

  return state;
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
  const categories = new Map<string, ApiCategory>();
  let categoriesSupported = false;
  const units = new Map<string, ApiUnit>();
  const suppliers = new Map<string, ApiSupplier>();
  const products = new Map<string, ApiProduct>();
  const modifierGroups = new Map<string, ApiModifierGroup>();
  const deletedModifierGroups = new Set<string>();
  let modifiersSupported = false;
  const openBills = new Map<string, ApiOpenBill>();
  const pulledTransactions: Array<Record<string, unknown>> = [];
  let since: string | undefined;
  let pages = 0;
  let exhausted = false;

  while (pages < 50) {
    const response = await syncPull({
      since,
      limit: 200,
    });
    assertSameStore(sessionStoreId);

    for (const transaction of response.data.transactions ?? []) {
      if (transaction && typeof transaction === "object") {
        pulledTransactions.push(transaction as Record<string, unknown>);
      }
    }

    // Server tanpa migrasi kategori tidak mengirim kunci "categories" sama sekali.
    if (Array.isArray(response.data.categories)) {
      categoriesSupported = true;
      for (const category of response.data.categories) {
        if (category?.id && !categories.has(category.id)) {
          categories.set(category.id, category);
        }
      }
    }

    for (const unit of response.data.units ?? []) {
      if (unit?.id && !units.has(unit.id)) {
        units.set(unit.id, unit);
      }
    }

    for (const supplier of response.data.suppliers ?? []) {
      if (supplier?.id && !suppliers.has(supplier.id)) {
        suppliers.set(supplier.id, supplier);
      }
    }

    for (const product of response.data.products ?? []) {
      if (product?.id && !products.has(product.id)) {
        products.set(product.id, product);
      }
    }

    // Server tanpa fitur grup pilihan tidak mengirim kunci "modifier_groups".
    if (Array.isArray(response.data.modifier_groups)) {
      modifiersSupported = true;
      for (const group of response.data.modifier_groups) {
        if (group?.id && !modifierGroups.has(group.id)) {
          modifierGroups.set(group.id, group);
        }
      }
    }
    for (const id of response.data.deleted_modifier_groups ?? []) {
      if (typeof id === "string") deletedModifierGroups.add(id);
    }

    for (const bill of response.data.open_bills ?? []) {
      if (!bill || typeof bill.id !== "string") continue;
      const previous = openBills.get(bill.id);
      openBills.set(bill.id, previous ? newerServerBill(previous, bill) : bill);
    }

    pages += 1;
    if (!response.meta.has_more) {
      exhausted = true;
      break;
    }
    const nextCursor = response.meta.next_cursor ?? undefined;
    if (!nextCursor || nextCursor === since) break;
    since = nextCursor;
  }

  assertSameStore(sessionStoreId);
  const state = collectPendingCatalogState();
  const role = loadAuthSession()?.user.role;
  const canManageCatalog = role !== "cashier";
  const managesCategories = role === "owner" || role === "admin" || role === "warehouse";

  setCategoryServerReady(categoriesSupported);
  if (categoriesSupported) {
    // Server sudah punya kategori: toko ini sudah diatur (atau sudah dipindah dari
    // perangkat lain). Id kategori teks lama di perangkat ini tidak dipakai lagi,
    // supaya kategori yang sengaja dihapus tidak muncul kembali dari data contoh.
    if (exhausted && categories.size > 0) markLegacyCategoryUpgradeDone();
    applyPulledCategories([...categories.values()], state, { fullSnapshot: exhausted });
  }
  applyPulledUnits([...units.values()], state, { fullSnapshot: exhausted });
  applyPulledSuppliers([...suppliers.values()], state, {
    fullSnapshot: exhausted && canManageCatalog,
  });
  if (modifiersSupported) {
    applyPulledModifierGroups(
      [...modifierGroups.values()],
      [...deletedModifierGroups],
      {
        pendingGroupUpserts: state.pendingModifierGroupUpserts,
        pendingGroupOrders: state.pendingModifierGroupOrders,
        pendingGroupDeletes: state.pendingModifierGroupDeletes,
      },
      { fullSnapshot: exhausted },
    );
  }
  applyPulledCatalog([...products.values()], state, { fullSnapshot: exhausted });
  applyPulledOpenBills([...openBills.values()]);

  // Sekali per toko, hanya bila server belum punya kategori: produk lama berkategori
  // teks (mis. "minuman") dipindah ke kategori toko. Hanya pengelola katalog yang
  // boleh membuat kategori; kasir menunggu pengelola.
  if (categoriesSupported && exhausted && managesCategories && !isLegacyCategoryUpgradeDone()) {
    assertSameStore(sessionStoreId);
    upgradeLegacyCategories();
  }

  if (pulledTransactions.length > 0) {
    // Status transaksi (mis. dibatalkan di perangkat lain) ikut memperbarui cache riwayat.
    const { loadCachedDetail, mergeTransactionsCache, saveCachedDetail } = await import(
      "./transactions-api"
    );
    const summaries: Parameters<typeof mergeTransactionsCache>[0] = [];

    for (const raw of pulledTransactions) {
      if (raw.deleted_at || raw.is_sample === true) continue;
      const id = typeof raw.id === "string" ? raw.id : "";
      if (!id) continue;

      const rawStatus = raw.status;
      const status: "completed" | "open" | "voided" =
        rawStatus === "voided" || rawStatus === "open" ? rawStatus : "completed";
      const items = Array.isArray(raw.items)
        ? (raw.items as Array<{ qty?: unknown; unit_name?: unknown }>)
        : [];
      const quantityGroups = new Map<string, { unit: string | null; qty: number }>();
      for (const item of items) {
        const qty = Number(item.qty ?? 0);
        if (!Number.isFinite(qty) || qty <= 0) continue;
        const unit =
          typeof item.unit_name === "string" && item.unit_name.trim() !== ""
            ? item.unit_name.trim()
            : null;
        const key = unit ?? "";
        const existing = quantityGroups.get(key);
        if (existing) existing.qty += qty;
        else quantityGroups.set(key, { unit, qty });
      }
      const payments = Array.isArray(raw.payments)
        ? (raw.payments as Array<{ method?: unknown }>)
        : [];
      const paymentMethods: Array<"cash" | "qris" | "transfer" | "card"> = [];
      for (const payment of payments) {
        const method = payment.method;
        if (
          (method === "cash" ||
            method === "qris" ||
            method === "transfer" ||
            method === "card") &&
          !paymentMethods.includes(method)
        ) {
          paymentMethods.push(method);
        }
      }
      const total = Number(raw.total);
      const customerName =
        typeof raw.customer_name === "string" && raw.customer_name.trim() !== ""
          ? raw.customer_name
          : null;

      summaries.push({
        id,
        number: typeof raw.transaction_number === "string" ? raw.transaction_number : "",
        occurredAt: typeof raw.occurred_at === "string" ? raw.occurred_at : "",
        customerName,
        cashierName:
          typeof raw.cashier_name === "string" && raw.cashier_name.trim() !== ""
            ? raw.cashier_name
            : null,
        status,
        total: Number.isFinite(total) ? total : 0,
        itemCount: items.reduce((sum, item) => sum + Number(item.qty ?? 0), 0),
        productCount: items.length,
        quantities: [...quantityGroups.values()],
        paymentMethods,
        syncState: "synced",
        isLocal: false,
      });

      const cached = loadCachedDetail(id);
      if (cached.detail) {
        saveCachedDetail(id, {
          ...cached.detail,
          status,
          total: Number.isFinite(total) ? total : cached.detail.total,
          voidedAt: typeof raw.voided_at === "string" ? raw.voided_at : null,
          voidReason: typeof raw.void_reason === "string" ? raw.void_reason : null,
        });
      }
    }

    mergeTransactionsCache(summaries);
  }
}

function validationMessage(error: ApiError): string {
  const firstError = Object.values(error.errors)[0]?.[0];
  return firstError ?? error.message;
}

async function pushQueue(): Promise<boolean> {
  let pushedAny = false;
  const sessionStoreId = getAuthStoreId();
  const queue = loadSyncQueue();
  const items = queue.filter((item) => item.status !== "failed");
  // Upsert grup topping yang gagal: transaksi/open bill yang memakai opsinya ditahan.
  // Antrean dikirim berurutan (FIFO), jadi upsert grup selalu terkirim lebih dulu
  // daripada transaksi yang dibuat sesudahnya dalam siklus yang sama.
  let failedGroups = failedModifierGroupIndex(queue);
  // Satu sumber penahanan (grup gagal + FIFO Open Bill); dihitung ulang setiap
  // failedGroups berubah di dalam siklus ini.
  let holds = computeQueueHolds(items, failedGroups);
  // Sekali satu item Open Bill ditahan, semua item sesudahnya untuk bill yang sama
  // ikut ditahan agar urutan upsert → delete/transaksi tidak terpecah.
  const heldBillIds = new Set<string>();
  const refreshHolds = (fromIndex = 0) => {
    const remaining = items.slice(fromIndex);
    holds = computeQueueHolds(remaining, failedGroups);
    for (const candidate of remaining) {
      if (!holds.has(candidate.id)) continue;
      const heldBillId = queueBillId(candidate);
      if (heldBillId) heldBillIds.add(heldBillId);
    }
  };
  refreshHolds();

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    // Request tidak lagi membawa store_id: server memakai toko dari token. Bila akun
    // berganti (mis. daftar toko baru) di tengah siklus, berhenti sebelum antrean toko
    // lama terkirim dengan token toko baru.
    assertSameStore(sessionStoreId);
    if (
      (item.type === "category_upsert" || item.type === "category_delete") &&
      !isCategoryServerReady()
    ) {
      // Server belum menjalankan migrasi kategori: tunggu, jangan blokir antrean lain.
      continue;
    }
    const billId = queueBillId(item);
    if ((billId && heldBillIds.has(billId)) || holds.has(item.id)) {
      // Tetap pending; SyncFailedDialog menjelaskan keterkaitannya.
      if (billId) heldBillIds.add(billId);
      continue;
    }
    let request: SyncPushRequest;
    try {
      request = buildPushRequest(item);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Payload tidak valid.";
      markSyncItemFailed(item.id, message);
      if (item.type === "modifier_group_upsert") {
        addFailedModifierGroup(failedGroups, item, message);
        refreshHolds(index + 1);
      }
      continue;
    }

    try {
      const response = await syncPush(request);
      assertSameStore(sessionStoreId);
      if (item.type === "modifier_group_upsert") {
        const groupId = modifierGroupIdOf(item);
        const result =
          (response.data?.modifier_groups ?? []).find((entry) => entry?.id === groupId) ??
          response.data?.modifier_groups?.[0];
        if (result?.status === "missing") {
          // Urutan untuk grup yang sudah dihapus/tidak ada: buang dari antrean dengan aman.
          removeSyncItem(item.id);
          pushedAny = true;
          continue;
        }
        removeSyncItem(item.id);
        const payload = (item.payload ?? {}) as Record<string, unknown>;
        if (payload.orderOnly !== true && groupId) {
          if (removeOlderFailedModifierGroupUpserts(groupId, item)) {
            failedGroups = failedModifierGroupIndex(loadSyncQueue());
            refreshHolds(index + 1);
          }
        }
        pushedAny = true;
        backoffMs = INITIAL_BACKOFF_MS;
        continue;
      }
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
        if (item.type === "modifier_group_upsert") {
          addFailedModifierGroup(failedGroups, item, validationMessage(error));
          refreshHolds(index + 1);
        }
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
  if (Date.now() < blockedUntil) return;
  if (!getAuthToken() || isReauthRequired() || isDeviceDisabled()) return;

  inFlight = (async () => {
    let pullError: unknown = null;

    try {
      ensureOpenBillsQueued();

      try {
        await pullCatalog();
      } catch (error) {
        pullError = error;
      }

      if (
        pullError instanceof ApiError &&
        (pullError.kind === "device_disabled" || pullError.kind === "rate_limited")
      ) {
        throw pullError;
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

      // Item tertahan tidak boleh memicu polling cepat: biarkan backoff apa adanya
      // (dan interval normal 15 detik yang mencoba lagi) sampai ada yang terkirim.
      if (pushed || !hasHeldPending()) {
        backoffMs = INITIAL_BACKOFF_MS;
      }
    } catch (error) {
      const authStopped =
        error instanceof ApiError &&
        (error.kind === "unauthorized" ||
          error.kind === "forbidden" ||
          error.kind === "device_disabled");
      const retryAfter = retryAfterDelayMs(error);
      if (retryAfter !== null) {
        // Hadapi 429: hormati Retry-After dan jangan tandai item antrean gagal.
        clearRetryTimer();
        blockedUntil = Date.now() + retryAfter;
      }
      if (!authStopped && !isReauthRequired() && !isDeviceDisabled()) {
        scheduleRetry(retryAfter ?? undefined);
      }
    } finally {
      inFlight = null;
      if (
        retryTimer === null &&
        isOnline() &&
        !isReauthRequired() &&
        !isDeviceDisabled() &&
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
  if (isReauthRequired() || isDeviceDisabled()) return;
  requestSyncRun();
}

/**
 * Lanjutkan sinkronisasi setelah pengguna berhasil masuk lagi.
 * Antrean lama tetap utuh dan langsung dikirim dengan token baru.
 */
export function resumeSyncAfterLogin(): void {
  if (typeof window === "undefined") return;
  backoffMs = INITIAL_BACKOFF_MS;
  clearRetryTimer();
  if (isOnline() && !isDeviceDisabled()) {
    requestSyncRun();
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
    requestSyncRun();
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
    blockedUntil = 0;
  };
}

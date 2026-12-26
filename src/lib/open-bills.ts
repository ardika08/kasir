import type { ApiOpenBill } from "./api";
import type { SelectedModifier } from "../data/modifiers";
import { allowsDecimalQty, type LineDiscount } from "./cart";
import { sanitizeModifiers } from "./modifiers";
import { resolveFrontendProductId } from "./catalog";
import { loadInventoryProducts } from "./inventory-storage";
import { readStorage, removeStorage, resolveStorageKey, writeStorage } from "./storage";
import { enqueueSyncItem, loadSyncQueue } from "./sync-queue";

export const OPEN_BILLS_STORAGE_KEY = "kasirpro:open-bills:v1";
export const ACTIVE_OPEN_BILL_KEY = "kasirpro:active-open-bill:v1";

const OPEN_BILLS_EVENT = "kasirpro:open-bills-changed";

export type OpenBillSyncState = "pending" | "synced" | "failed";

export type StoredOpenBillItem = {
  productId: string;
  qty: number;
  discount?: LineDiscount;
  /** Snapshot pilihan (topping) per item. */
  modifiers?: SelectedModifier[];
  /** Harga DASAR per unit yang dipakai menghitung total bill (dikirim sebagai `unit_price`). */
  price?: number;
};

export type StoredOpenBill = {
  id: string;
  customerName: string;
  createdAt: string;
  items: StoredOpenBillItem[];
  orderDiscount?: LineDiscount;
  total: number;
  itemCount: number;
  /** Waktu perubahan lokal terakhir; dipakai untuk resolusi konflik tarik data. */
  updatedAt?: string;
  syncState?: OpenBillSyncState;
  syncError?: string | null;
};

type StoredOpenBills = {
  version: 1;
  bills: StoredOpenBill[];
};

type QueuedPayload = {
  id?: unknown;
  openBillId?: unknown;
};

function notifyOpenBillsChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(OPEN_BILLS_EVENT));
}

export function subscribeOpenBills(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocalChange = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === resolveStorageKey(OPEN_BILLS_STORAGE_KEY)) listener();
  };

  window.addEventListener(OPEN_BILLS_EVENT, handleLocalChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(OPEN_BILLS_EVENT, handleLocalChange);
    window.removeEventListener("storage", handleStorage);
  };
}

export function createOpenBillId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function normalizeStoredBill(raw: StoredOpenBill): StoredOpenBill | null {
  if (
    typeof raw?.id !== "string" ||
    typeof raw?.createdAt !== "string" ||
    !Array.isArray(raw?.items)
  ) {
    return null;
  }

  const items = raw.items.filter(
    (item): item is StoredOpenBillItem =>
      typeof item?.productId === "string" &&
      typeof item?.qty === "number" &&
      Number.isFinite(item.qty),
  );
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt !== ""
      ? raw.updatedAt
      : raw.createdAt;
  const syncState: OpenBillSyncState =
    raw.syncState === "synced" || raw.syncState === "failed"
      ? raw.syncState
      : "pending";
  const orderDiscount =
    raw.orderDiscount &&
    (raw.orderDiscount.type === "nominal" || raw.orderDiscount.type === "percent") &&
    Number.isFinite(Number(raw.orderDiscount.value)) &&
    Number(raw.orderDiscount.value) > 0
      ? { type: raw.orderDiscount.type, value: Number(raw.orderDiscount.value) }
      : undefined;

  return {
    id: raw.id,
    customerName: typeof raw.customerName === "string" ? raw.customerName : "",
    createdAt: raw.createdAt,
    updatedAt,
    syncState,
    syncError: typeof raw.syncError === "string" ? raw.syncError : null,
    items: items.map((item) => {
      const modifiers = sanitizeModifiers(item.modifiers);
      const price = Number(item.price);
      return {
        productId: item.productId,
        qty: item.qty,
        ...(item.discount ? { discount: item.discount } : {}),
        modifiers,
        ...(item.price !== undefined && Number.isFinite(price) && price >= 0 ? { price } : {}),
      };
    }),
    ...(orderDiscount ? { orderDiscount } : {}),
    total: Number.isFinite(Number(raw.total)) ? Number(raw.total) : 0,
    itemCount: Number.isFinite(Number(raw.itemCount)) ? Number(raw.itemCount) : 0,
  };
}

export function loadOpenBills(): StoredOpenBill[] {
  const stored = readStorage<Partial<StoredOpenBills> | null>(OPEN_BILLS_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.bills)) {
    return [];
  }

  return stored.bills
    .map((bill) => normalizeStoredBill(bill))
    .filter((bill): bill is StoredOpenBill => bill !== null);
}

export function saveOpenBills(bills: StoredOpenBill[]): void {
  const payload: StoredOpenBills = { version: 1, bills };
  writeStorage(OPEN_BILLS_STORAGE_KEY, payload);
  notifyOpenBillsChanged();
}

function enqueueOpenBillUpsert(bill: StoredOpenBill): void {
  enqueueSyncItem("open_bill_upsert", {
    id: bill.id,
    customerName: bill.customerName,
    createdAt: bill.createdAt,
    updatedAt: bill.updatedAt ?? bill.createdAt,
    items: bill.items,
    ...(bill.orderDiscount ? { orderDiscount: bill.orderDiscount } : {}),
    total: bill.total,
    itemCount: bill.itemCount,
  });
}

export function addOpenBill(bill: StoredOpenBill): StoredOpenBill[] {
  const now = new Date().toISOString();
  const nextBill: StoredOpenBill = {
    id: bill.id,
    customerName: bill.customerName ?? "",
    createdAt: bill.createdAt,
    updatedAt: now,
    syncState: "pending",
    syncError: null,
    items: bill.items,
    ...(bill.orderDiscount ? { orderDiscount: bill.orderDiscount } : {}),
    total: bill.total,
    itemCount: bill.itemCount,
  };
  const bills = [nextBill, ...loadOpenBills().filter((candidate) => candidate.id !== nextBill.id)];
  saveOpenBills(bills);
  enqueueOpenBillUpsert(nextBill);
  return bills;
}

export function updateOpenBill(id: string, patch: Partial<StoredOpenBill>): StoredOpenBill[] {
  const now = new Date().toISOString();
  let updated: StoredOpenBill | null = null;

  const bills = loadOpenBills().map((bill) => {
    if (bill.id !== id) return bill;

    const merged = { ...bill, ...patch };
    const orderDiscount =
      "orderDiscount" in patch
        ? patch.orderDiscount
        : patch.items
          ? undefined
          : bill.orderDiscount;
    updated = {
      id: bill.id,
      customerName: merged.customerName ?? "",
      createdAt: merged.createdAt ?? bill.createdAt,
      updatedAt: now,
      syncState: "pending",
      syncError: null,
      items: merged.items,
      ...(orderDiscount ? { orderDiscount } : {}),
      total: merged.total,
      itemCount: merged.itemCount,
    };
    return updated;
  });

  if (updated) {
    saveOpenBills(bills);
    enqueueOpenBillUpsert(updated);
  }
  return bills;
}

export function removeOpenBill(
  id: string,
  options?: { enqueue?: boolean },
): StoredOpenBill[] {
  const bills = loadOpenBills().filter((bill) => bill.id !== id);
  saveOpenBills(bills);

  if (options?.enqueue !== false) {
    enqueueSyncItem("open_bill_delete", { id });
  }
  return bills;
}

function patchBillSyncState(
  id: string,
  patch: {
    syncState: OpenBillSyncState;
    syncError?: string | null;
    expectedUpdatedAt?: string;
  },
): void {
  let changed = false;
  const bills = loadOpenBills().map((bill) => {
    if (bill.id !== id) return bill;
    if (
      patch.expectedUpdatedAt !== undefined &&
      (bill.updatedAt ?? bill.createdAt) !== patch.expectedUpdatedAt
    ) {
      return bill;
    }

    const nextError = patch.syncError ?? null;
    if ((bill.syncState ?? "pending") === patch.syncState && (bill.syncError ?? null) === nextError) {
      return bill;
    }

    changed = true;
    return { ...bill, syncState: patch.syncState, syncError: nextError };
  });

  if (changed) saveOpenBills(bills);
}

export function markOpenBillSynced(id: string, expectedUpdatedAt?: string): void {
  patchBillSyncState(id, { syncState: "synced", syncError: null, expectedUpdatedAt });
}

export function markOpenBillFailed(id: string, error: string): void {
  patchBillSyncState(id, { syncState: "failed", syncError: error });
}

export function markOpenBillPending(id: string): void {
  patchBillSyncState(id, { syncState: "pending", syncError: null });
}

/**
 * Antrekan Open Bill lama yang belum punya metadata sinkron (atau masih
 * pending tanpa item antrean) supaya ikut terkirim otomatis.
 */
export function ensureOpenBillsQueued(): void {
  const bills = loadOpenBills();
  if (bills.length === 0) return;

  const referenced = new Set<string>();
  for (const item of loadSyncQueue()) {
    const payload = (item.payload ?? {}) as QueuedPayload;
    if (item.type === "open_bill_upsert" || item.type === "open_bill_delete") {
      if (typeof payload.id === "string") referenced.add(payload.id);
    } else if (item.type === "transaction" && typeof payload.openBillId === "string") {
      referenced.add(payload.openBillId);
    }
  }

  for (const bill of bills) {
    if ((bill.syncState ?? "pending") === "pending" && !referenced.has(bill.id)) {
      enqueueOpenBillUpsert(bill);
    }
  }
}

export function setActiveOpenBill(id: string | null): void {
  if (id) {
    writeStorage(ACTIVE_OPEN_BILL_KEY, id);
  } else {
    removeStorage(ACTIVE_OPEN_BILL_KEY);
  }
}

export function getActiveOpenBillId(): string | null {
  const value = readStorage<unknown>(ACTIVE_OPEN_BILL_KEY, null);
  return typeof value === "string" && value.length > 0 ? value : null;
}

function normalizeDiscountPair(type: unknown, value: unknown): LineDiscount | undefined {
  if (type !== "nominal" && type !== "percent") return undefined;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  return {
    type,
    value: type === "percent" ? Math.min(amount, 100) : amount,
  };
}

function computeItemCount(items: StoredOpenBillItem[]): number {
  const products = new Map(loadInventoryProducts().map((product) => [product.id, product]));
  const total = items.reduce((sum, item) => {
    const qty = Number(item.qty) || 0;
    if (qty <= 0) return sum;
    const product = products.get(item.productId);
    if (product && allowsDecimalQty(product.unit)) return sum + 1;
    return sum + qty;
  }, 0);
  return Math.round(total * 1000) / 1000;
}

function mapApiOpenBill(api: ApiOpenBill): StoredOpenBill {
  const updatedAt =
    typeof api.updated_at === "string" && api.updated_at !== ""
      ? api.updated_at
      : typeof api.created_at === "string" && api.created_at !== ""
        ? api.created_at
        : new Date().toISOString();
  const createdAt =
    typeof api.created_at === "string" && api.created_at !== "" ? api.created_at : updatedAt;

  const items: StoredOpenBillItem[] = (api.items ?? []).map((item) => {
    const qty = Number(item.qty);
    const discount = normalizeDiscountPair(item.discount_type, item.discount_value);
    const productId =
      typeof item.product_id === "string" && item.product_id !== ""
        ? resolveFrontendProductId(item.product_id)
        : "";

    const modifiers = sanitizeModifiers(item.modifiers);
    // Harga dasar snapshot server: base_unit_price, atau unit_price − pilihan (item lama).
    const unitPrice = Number(item.unit_price);
    const basePrice =
      item.base_unit_price !== null && item.base_unit_price !== undefined
        ? Number(item.base_unit_price)
        : Number.isFinite(unitPrice)
          ? unitPrice - Number(item.modifiers_total ?? 0)
          : Number.NaN;

    return {
      productId,
      qty: Number.isFinite(qty) ? qty : 0,
      ...(discount ? { discount } : {}),
      modifiers,
      ...(Number.isFinite(basePrice) && basePrice >= 0 ? { price: basePrice } : {}),
    };
  });
  const orderDiscount = normalizeDiscountPair(
    api.order_discount_type,
    api.order_discount_value,
  );

  return {
    id: api.id,
    customerName: typeof api.customer_name === "string" ? api.customer_name : "",
    createdAt,
    updatedAt,
    syncState: "synced",
    syncError: null,
    items,
    ...(orderDiscount ? { orderDiscount } : {}),
    total: Number.isFinite(Number(api.total)) ? Number(api.total) : 0,
    itemCount: computeItemCount(items),
  };
}

function isServerBillGone(api: ApiOpenBill): boolean {
  return (
    Boolean(api.deleted_at) || api.status === "completed" || api.status === "cancelled"
  );
}

/**
 * Gabungkan Open Bill dari server dengan data lokal.
 * Aturan konflik: perubahan lokal yang belum terkirim selalu menang; bila lokal
 * bersih, versi dengan `updated_at` terbaru yang dipakai. Bill yang selesai/
 * dihapus di server dihapus lokal, tetapi bill lokal yang belum pernah
 * tersinkron tidak pernah dihapus.
 */
export function applyPulledOpenBills(serverBills: ApiOpenBill[]): boolean {
  if (!Array.isArray(serverBills)) return false;

  const local = loadOpenBills();
  const referenced = new Set<string>();
  const paying = new Set<string>();

  for (const item of loadSyncQueue()) {
    const payload = (item.payload ?? {}) as QueuedPayload;
    if (item.type === "open_bill_upsert" || item.type === "open_bill_delete") {
      if (typeof payload.id === "string") referenced.add(payload.id);
    } else if (item.type === "transaction" && typeof payload.openBillId === "string") {
      paying.add(payload.openBillId);
    }
  }

  const serverById = new Map<string, ApiOpenBill>();
  for (const bill of serverBills) {
    if (!bill || typeof bill.id !== "string") continue;
    const previous = serverById.get(bill.id);
    if (!previous) {
      serverById.set(bill.id, bill);
      continue;
    }
    const previousTime = Date.parse(previous.updated_at ?? "");
    const nextTime = Date.parse(bill.updated_at ?? "");
    if (!Number.isFinite(previousTime) || (Number.isFinite(nextTime) && nextTime >= previousTime)) {
      serverById.set(bill.id, bill);
    }
  }

  const localIds = new Set(local.map((bill) => bill.id));
  const next: StoredOpenBill[] = [];
  const removedIds = new Set<string>();

  for (const bill of local) {
    const dirty =
      (bill.syncState ?? "pending") !== "synced" ||
      referenced.has(bill.id) ||
      paying.has(bill.id);
    if (dirty) {
      next.push(bill);
      continue;
    }

    const server = serverById.get(bill.id);
    if (!server) {
      next.push(bill);
      continue;
    }

    if (isServerBillGone(server)) {
      removedIds.add(bill.id);
      continue;
    }

    const serverTime = Date.parse(server.updated_at ?? server.created_at ?? "");
    const localTime = Date.parse(bill.updatedAt ?? bill.createdAt);
    if (
      Number.isFinite(serverTime) &&
      (!Number.isFinite(localTime) || serverTime > localTime)
    ) {
      next.push(mapApiOpenBill(server));
    } else {
      next.push(bill);
    }
  }

  for (const server of serverById.values()) {
    if (localIds.has(server.id)) continue;
    if (isServerBillGone(server)) continue;
    if (referenced.has(server.id) || paying.has(server.id)) continue;
    next.push(mapApiOpenBill(server));
  }

  const changed = JSON.stringify(next) !== JSON.stringify(local);
  if (changed) {
    saveOpenBills(next);
    if (removedIds.size > 0) {
      const activeId = getActiveOpenBillId();
      if (activeId && removedIds.has(activeId)) setActiveOpenBill(null);
    }
  }
  return changed;
}

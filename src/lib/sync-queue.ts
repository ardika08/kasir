import { readStorage, resolveStorageKey, writeStorage } from "./storage";

export const SYNC_QUEUE_STORAGE_KEY = "kasirpro:sync-queue:v1";

const SYNC_QUEUE_EVENT = "kasirpro:sync-queue-changed";

export type SyncQueueItemStatus = "pending" | "failed";

export type SyncQueueItemType =
  | "transaction"
  | "open_bill_upsert"
  | "open_bill_delete"
  | "category_upsert"
  | "category_delete"
  | "unit_upsert"
  | "unit_delete"
  | "supplier_upsert"
  | "supplier_delete"
  | "product_upsert"
  | "product_delete"
  | "stock_movement"
  | "modifier_group_upsert"
  | "modifier_group_delete";

export type SyncQueueItem = {
  id: string;
  type: SyncQueueItemType;
  createdAt: string;
  payload: Record<string, unknown>;
  status?: SyncQueueItemStatus;
  attempts?: number;
  lastError?: string;
  failedAt?: string;
};

const SUPPORTED_QUEUE_TYPES: SyncQueueItemType[] = [
  "transaction",
  "open_bill_upsert",
  "open_bill_delete",
  "category_upsert",
  "category_delete",
  "unit_upsert",
  "unit_delete",
  "supplier_upsert",
  "supplier_delete",
  "product_upsert",
  "product_delete",
  "stock_movement",
  "modifier_group_upsert",
  "modifier_group_delete",
];

function isSupportedQueueType(value: unknown): value is SyncQueueItemType {
  return typeof value === "string" && SUPPORTED_QUEUE_TYPES.includes(value as SyncQueueItemType);
}

type StoredSyncQueue = {
  version: 1;
  items: SyncQueueItem[];
};

function notifyQueueChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SYNC_QUEUE_EVENT));
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadSyncQueue(): SyncQueueItem[] {
  const stored = readStorage<Partial<StoredSyncQueue> | null>(SYNC_QUEUE_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.items)) {
    return [];
  }

  return stored.items
    .filter(
      (item) =>
        typeof item?.id === "string" &&
        isSupportedQueueType(item?.type) &&
        typeof item?.createdAt === "string",
    )
    .map((item) => ({
      ...item,
      status: item.status === "failed" ? "failed" : "pending",
    }));
}

export function saveSyncQueue(items: SyncQueueItem[]): void {
  const payload: StoredSyncQueue = { version: 1, items };
  writeStorage(SYNC_QUEUE_STORAGE_KEY, payload);
  notifyQueueChanged();
}

export function enqueueSyncItem(
  type: SyncQueueItem["type"],
  payload: Record<string, unknown>,
): SyncQueueItem {
  const item: SyncQueueItem = {
    id: createId(),
    type,
    createdAt: new Date().toISOString(),
    payload,
    status: "pending",
  };

  saveSyncQueue([...loadSyncQueue(), item]);
  return item;
}

export function removeSyncItem(id: string): SyncQueueItem[] {
  const items = loadSyncQueue().filter((item) => item.id !== id);
  saveSyncQueue(items);
  return items;
}

export function updateSyncItem(
  id: string,
  patch: Partial<Omit<SyncQueueItem, "id" | "type" | "createdAt" | "payload">>,
): SyncQueueItem[] {
  const items = loadSyncQueue().map((item) =>
    item.id === id ? { ...item, ...patch } : item,
  );
  saveSyncQueue(items);
  return items;
}

export function markSyncItemFailed(id: string, error: string): SyncQueueItem[] {
  return updateSyncItem(id, {
    status: "failed",
    lastError: error.slice(0, 500),
    failedAt: new Date().toISOString(),
  });
}

export function subscribeSyncQueue(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocalChange = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === resolveStorageKey(SYNC_QUEUE_STORAGE_KEY)) listener();
  };

  window.addEventListener(SYNC_QUEUE_EVENT, handleLocalChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(SYNC_QUEUE_EVENT, handleLocalChange);
    window.removeEventListener("storage", handleStorage);
  };
}

/* ---------- ketergantungan transaksi ↔ grup topping ---------- */

export type ModifierGroupFailure = { groupId: string; groupName: string; reason: string };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/**
 * Indeks id grup & id opsi dari upsert grup topping yang GAGAL (ditolak server).
 * Upsert khusus urutan diabaikan: grupnya sudah ada di server, opsi tidak berubah.
 */
export function failedModifierGroupIndex(items: SyncQueueItem[]): Map<string, ModifierGroupFailure> {
  const index = new Map<string, ModifierGroupFailure>();
  for (const item of items) {
    if (item.type !== "modifier_group_upsert" || item.status !== "failed") continue;
    addFailedModifierGroup(index, item);
  }
  return index;
}

export function modifierGroupIdOf(item: SyncQueueItem): string {
  if (item.type !== "modifier_group_upsert") return "";
  const payload = record(item.payload);
  const group = record(payload.group ?? payload);
  return typeof group.id === "string" ? group.id : "";
}

export function addFailedModifierGroup(
  index: Map<string, ModifierGroupFailure>,
  item: SyncQueueItem,
  reason = item.lastError ?? "",
): void {
  const payload = record(item.payload);
  if (payload.orderOnly === true) return;
  const group = record(payload.group ?? payload);
  const groupId = typeof group.id === "string" ? group.id : "";
  if (!groupId) return;
  const failure: ModifierGroupFailure = {
    groupId,
    groupName: typeof group.name === "string" && group.name.trim() ? group.name.trim() : "tanpa nama",
    reason,
  };
  index.set(groupId, failure);
  for (const option of Array.isArray(group.options) ? group.options : []) {
    const id = record(option).id;
    if (typeof id === "string" && id) index.set(id, failure);
  }
}

/**
 * Hapus item gagal `modifier_group_upsert` yang lebih lama untuk grup yang sama
 * setelah upsert PENUH yang lebih baru berhasil terkirim, agar transaksi yang
 * tertahan karena versi lama langsung dilepas.
 */
export function removeOlderFailedModifierGroupUpserts(
  groupId: string,
  newerItem: SyncQueueItem,
): boolean {
  if (!groupId) return false;
  const queue = loadSyncQueue();
  const newerIndex = queue.findIndex((item) => item.id === newerItem.id);
  let removed = false;
  const next = queue.filter((candidate, index) => {
    if (candidate.type !== "modifier_group_upsert" || candidate.status !== "failed") return true;
    if (record(candidate.payload).orderOnly === true) return true;
    if (modifierGroupIdOf(candidate) !== groupId) return true;
    const older =
      newerIndex !== -1 ? index < newerIndex : candidate.createdAt <= newerItem.createdAt;
    if (!older) return true;
    removed = true;
    return false;
  });
  if (removed) saveSyncQueue(next);
  return removed;
}

/** Ada upsert PENUH grup yang lebih baru di antrean (mis. versi perbaikan)? */
export function hasNewerModifierGroupUpsert(
  items: SyncQueueItem[],
  item: SyncQueueItem,
): boolean {
  if (item.type !== "modifier_group_upsert") return false;
  const groupId = modifierGroupIdOf(item);
  if (!groupId) return false;
  const index = items.findIndex((candidate) => candidate.id === item.id);
  if (index === -1) return false;
  return items.slice(index + 1).some((candidate) => {
    if (candidate.type !== "modifier_group_upsert") return false;
    // Versi baru yang juga gagal tidak akan terkirim otomatis: jangan janjikan itu.
    if (candidate.status === "failed") return false;
    if (record(candidate.payload).orderOnly === true) return false;
    return modifierGroupIdOf(candidate) === groupId;
  });
}

/**
 * Transaksi / Open Bill yang memakai opsi dari grup yang gagal disimpan. Item seperti
 * ini DITAHAN (tidak dikirim) karena server akan menolak opsi yang belum pernah ada;
 * dilepas otomatis setelah upsert grup terkirim atau dihapus dari antrean.
 */
export function modifierGroupHoldFor(
  item: SyncQueueItem,
  index: Map<string, ModifierGroupFailure>,
): ModifierGroupFailure | null {
  if (index.size === 0) return null;
  if (item.type !== "transaction" && item.type !== "open_bill_upsert") return null;
  const lines = record(item.payload).items;
  for (const line of Array.isArray(lines) ? lines : []) {
    const modifiers = record(line).modifiers;
    for (const modifier of Array.isArray(modifiers) ? modifiers : []) {
      const entry = record(modifier);
      const optionId = entry.optionId ?? entry.option_id;
      const groupId = entry.groupId ?? entry.group_id;
      const hit =
        (typeof optionId === "string" ? index.get(optionId) : undefined) ??
        (typeof groupId === "string" ? index.get(groupId) : undefined);
      if (hit) return hit;
    }
  }
  return null;
}

/* ---------- penahanan FIFO per Open Bill ---------- */

/** Id Open Bill yang disentuh item antrean (upsert/delete bill atau transaksi pembayar). */
export function queueBillId(item: SyncQueueItem): string {
  const payload = record(item.payload);
  if (item.type === "open_bill_upsert" || item.type === "open_bill_delete") {
    return typeof payload.id === "string" ? payload.id : "";
  }
  if (item.type === "transaction") {
    return typeof payload.openBillId === "string" ? payload.openBillId : "";
  }
  return "";
}

function billCustomerName(item: SyncQueueItem): string {
  const name = record(item.payload).customerName;
  return typeof name === "string" ? name.trim() : "";
}

export type QueueHold =
  | { kind: "group"; failure: ModifierGroupFailure }
  | {
      kind: "bill";
      billId: string;
      billLabel: string;
      failure: ModifierGroupFailure | null;
    };

/**
 * Simulasikan penahanan antrean secara FIFO: transaksi/Open Bill yang memakai
 * grup gagal ditahan, lalu semua item SESUDAHNYA untuk Open Bill yang sama ikut
 * ditahan (dan sebaliknya bila transaksi pembayar bill ditahan).
 */
export function computeQueueHolds(
  items: SyncQueueItem[],
  failedGroups: Map<string, ModifierGroupFailure>,
): Map<string, QueueHold> {
  const holds = new Map<string, QueueHold>();
  const billLabels = new Map<string, string>();
  const heldBills = new Map<string, { billLabel: string; failure: ModifierGroupFailure | null }>();

  for (const item of items) {
    if (item.status === "failed") continue;
    const billId = queueBillId(item);
    if (billId) {
      const customer = billCustomerName(item);
      if (customer) billLabels.set(billId, customer);
      else if (!billLabels.has(billId)) billLabels.set(billId, `#${billId.slice(0, 8)}`);
    }

    const billHold = billId ? heldBills.get(billId) : undefined;
    if (billHold) {
      holds.set(item.id, {
        kind: "bill",
        billId,
        billLabel: billHold.billLabel,
        failure: billHold.failure,
      });
      continue;
    }

    const failure = modifierGroupHoldFor(item, failedGroups);
    if (failure) {
      holds.set(item.id, { kind: "group", failure });
      if (billId) {
        heldBills.set(billId, {
          billLabel: billLabels.get(billId) ?? `#${billId.slice(0, 8)}`,
          failure,
        });
      }
    }
  }

  return holds;
}

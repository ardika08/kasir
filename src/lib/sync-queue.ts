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

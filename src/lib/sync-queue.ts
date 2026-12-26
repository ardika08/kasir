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

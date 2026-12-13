import { readStorage, writeStorage } from "./storage";

export const SYNC_QUEUE_STORAGE_KEY = "kasirpro:sync-queue:v1";

const SYNC_QUEUE_EVENT = "kasirpro:sync-queue-changed";

export type SyncQueueItem = {
  id: string;
  type: "transaction";
  createdAt: string;
  payload: Record<string, unknown>;
};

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

  return stored.items.filter(
    (item) =>
      typeof item?.id === "string" &&
      item?.type === "transaction" &&
      typeof item?.createdAt === "string",
  );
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
  };

  saveSyncQueue([...loadSyncQueue(), item]);
  return item;
}

export function removeSyncItem(id: string): SyncQueueItem[] {
  const items = loadSyncQueue().filter((item) => item.id !== id);
  saveSyncQueue(items);
  return items;
}

export function subscribeSyncQueue(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocalChange = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === SYNC_QUEUE_STORAGE_KEY) listener();
  };

  window.addEventListener(SYNC_QUEUE_EVENT, handleLocalChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(SYNC_QUEUE_EVENT, handleLocalChange);
    window.removeEventListener("storage", handleStorage);
  };
}

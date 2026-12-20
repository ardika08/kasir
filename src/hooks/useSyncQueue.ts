import { useEffect, useState } from "react";
import { loadSyncQueue, subscribeSyncQueue, type SyncQueueItem } from "../lib/sync-queue";

export function useSyncQueue() {
  const [items, setItems] = useState<SyncQueueItem[]>(() => loadSyncQueue());

  useEffect(() => {
    return subscribeSyncQueue(() => setItems(loadSyncQueue()));
  }, []);

  const pendingItems = items.filter((item) => item.status !== "failed");
  const failedItems = items.filter((item) => item.status === "failed");

  return {
    items,
    pendingItems,
    failedItems,
    pendingCount: pendingItems.length,
    failedCount: failedItems.length,
  };
}

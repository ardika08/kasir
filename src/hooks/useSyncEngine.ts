import { useEffect } from "react";
import { startSyncEngine } from "../lib/sync-engine";

export function useSyncEngine(): void {
  useEffect(() => startSyncEngine(), []);
}

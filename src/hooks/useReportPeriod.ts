import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { subscribeSyncQueue } from "../lib/sync-queue";
import { useSyncQueue } from "./useSyncQueue";
import type { DateRange } from "../lib/date-range";
import {
  applyLocalQueue,
  describeReportError,
  loadCachedReport,
  loadServerReport,
  reportCacheKey,
  saveCachedReport,
  type ReportErrorInfo,
  type ServerReportData,
} from "../lib/reports-api";

type ReportState = {
  key: string;
  serverData: ServerReportData | null;
  savedAt: string | null;
  source: "server" | "cache" | null;
  error: ReportErrorInfo | null;
  loading: boolean;
};

export function useReportPeriod(range: DateRange) {
  const { items: queueItems } = useSyncQueue();
  const [refreshTick, setRefreshTick] = useState(0);
  const [state, setState] = useState<ReportState>({
    key: "",
    serverData: null,
    savedAt: null,
    source: null,
    error: null,
    loading: true,
  });
  const requestSeq = useRef(0);

  const key = reportCacheKey(range);
  const start = range.start;
  const end = range.end;

  useEffect(() => {
    const bump = () => setRefreshTick((tick) => tick + 1);
    window.addEventListener("online", bump);
    window.addEventListener("offline", bump);
    window.addEventListener("focus", bump);
    const unsubscribe = subscribeSyncQueue(bump);

    return () => {
      window.removeEventListener("online", bump);
      window.removeEventListener("offline", bump);
      window.removeEventListener("focus", bump);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const seq = ++requestSeq.current;
    const activeRange: DateRange = { preset: "custom", start, end };

    setState((previous) =>
      previous.key === key
        ? { ...previous, loading: true, error: null }
        : {
            key,
            serverData: null,
            savedAt: null,
            source: null,
            error: null,
            loading: true,
          },
    );

    loadServerReport(activeRange)
      .then((data) => {
        if (seq !== requestSeq.current) return;
        saveCachedReport(activeRange, data);
        setState({
          key,
          serverData: data,
          savedAt: new Date().toISOString(),
          source: "server",
          error: null,
          loading: false,
        });
      })
      .catch((error: unknown) => {
        if (seq !== requestSeq.current) return;
        const cached = loadCachedReport(activeRange);
        setState({
          key,
          serverData: cached?.data ?? null,
          savedAt: cached?.savedAt ?? null,
          source: cached ? "cache" : null,
          error: describeReportError(error),
          loading: false,
        });
      });
  }, [key, start, end, refreshTick]);

  const refresh = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  const aligned = state.key === key;
  const serverData = aligned ? state.serverData : null;

  const data = useMemo(() => {
    if (!serverData) return null;
    return applyLocalQueue(serverData, { preset: range.preset, start, end }, queueItems);
  }, [serverData, range.preset, start, end, queueItems]);

  return {
    data,
    loading: !aligned || state.loading,
    error: aligned ? state.error : null,
    source: aligned ? state.source : null,
    savedAt: aligned ? state.savedAt : null,
    refresh,
  };
}

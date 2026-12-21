import { useMemo } from "react";
import { createRange } from "../lib/date-range";
import { useReportPeriod } from "./useReportPeriod";

/**
 * Ringkasan hari ini = backend (/api/reports/summary) + transaksi lokal hari
 * ini yang masih ada di antrean sinkronisasi (belum terkirim ke server).
 */
export function useTodaySummary() {
  const todayRange = useMemo(() => createRange("today"), []);
  const report = useReportPeriod(todayRange);
  const summary = report.data?.summary;

  return {
    transactions: summary?.transactionsCount ?? 0,
    revenue: summary?.total ?? 0,
    cashIn: summary?.cashIn ?? 0,
    localCount: report.data?.localCount ?? 0,
    hasData: (summary?.transactionsCount ?? 0) > 0,
    loading: report.loading,
    error: report.error,
    source: report.source,
    savedAt: report.savedAt,
    refresh: report.refresh,
  };
}

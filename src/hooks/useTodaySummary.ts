import { useSyncQueue } from "./useSyncQueue";
import { reportSummary } from "../data/reports";

function isSameLocalDay(iso: string, reference: Date): boolean {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return false;

  return (
    date.getFullYear() === reference.getFullYear() &&
    date.getMonth() === reference.getMonth() &&
    date.getDate() === reference.getDate()
  );
}

export function useTodaySummary() {
  const { items } = useSyncQueue();

  const today = new Date();
  const localTransactions = items.filter((item) => isSameLocalDay(item.createdAt, today));

  const localRevenue = localTransactions.reduce((total, item) => {
    const value = Number(item.payload.total);
    return total + (Number.isFinite(value) ? value : 0);
  }, 0);

  const localCount = localTransactions.length;

  return {
    transactions: reportSummary.transactions + localCount,
    revenue: reportSummary.revenue + localRevenue,
    cashIn: reportSummary.cashIn + localRevenue,
    transactionsDelta: reportSummary.transactionsDelta,
    revenueDelta: reportSummary.revenueDelta,
    cashInDelta: reportSummary.cashInDelta,
    localCount,
    hasData: reportSummary.transactions + localCount > 0,
  };
}

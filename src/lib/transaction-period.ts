import { createRange, formatRangeLabel, isRangeValid, type DateRange } from "./date-range";
import { toISODate } from "./date-range";

export type TransactionPeriodPreset = "all" | "today" | "7d" | "month" | "custom";

export type TransactionPeriod = {
  preset: TransactionPeriodPreset;
  start: string;
  end: string;
};

export function createTransactionPeriod(
  preset: TransactionPeriodPreset,
  reference = new Date(),
): TransactionPeriod {
  if (preset === "all") {
    return { preset, start: "", end: "" };
  }

  const range = createRange(preset === "custom" ? "today" : preset, reference);
  return { preset, start: range.start, end: range.end };
}

export function isTransactionPeriodValid(period: TransactionPeriod): boolean {
  if (period.preset === "all") return true;
  if (!period.start || !period.end) return false;

  return isRangeValid({
    preset: "custom",
    start: period.start,
    end: period.end,
  });
}

export function formatTransactionPeriod(period: TransactionPeriod): string {
  if (period.preset === "all") return "Semua waktu";

  if (!isTransactionPeriodValid(period)) return "Periode tidak valid";

  const range: DateRange = {
    preset:
      period.preset === "today"
        ? "today"
        : period.preset === "7d"
          ? "7d"
          : period.preset === "month"
            ? "month"
            : "custom",
    start: period.start,
    end: period.end,
  };

  return formatRangeLabel(range);
}

export function isTransactionInPeriod(isoDate: string, period: TransactionPeriod): boolean {
  if (period.preset === "all") return true;
  if (!isTransactionPeriodValid(period)) return false;

  const date = new Date(isoDate);

  if (Number.isNaN(date.getTime())) return false;

  const iso = toISODate(date);
  return iso >= period.start && iso <= period.end;
}

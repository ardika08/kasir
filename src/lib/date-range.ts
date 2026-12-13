export type DateRangePreset = "today" | "7d" | "month" | "custom";

export type DateRange = {
  preset: DateRangePreset;
  start: string;
  end: string;
};

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const monthYearFormatter = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
});

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseISODate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function shiftISODate(isoDate: string, days: number): string {
  const date = parseISODate(isoDate);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function createRange(preset: DateRangePreset, reference = new Date()): DateRange {
  const end = toISODate(reference);

  if (preset === "today") {
    return { preset, start: end, end };
  }

  if (preset === "7d") {
    return { preset, start: shiftISODate(end, -6), end };
  }

  if (preset === "month") {
    const start = toISODate(new Date(reference.getFullYear(), reference.getMonth(), 1));
    return { preset, start, end };
  }

  return { preset: "custom", start: end, end };
}

export function isRangeValid(range: DateRange): boolean {
  if (!range.start || !range.end) return false;
  return parseISODate(range.start).getTime() <= parseISODate(range.end).getTime();
}

export function rangeDayCount(range: DateRange): number {
  if (!isRangeValid(range)) return 0;

  const start = parseISODate(range.start).getTime();
  const end = parseISODate(range.end).getTime();
  return Math.round((end - start) / 86_400_000) + 1;
}

export function formatRangeLabel(range: DateRange): string {
  if (!isRangeValid(range)) return "Periode tidak valid";

  const start = parseISODate(range.start);
  const end = parseISODate(range.end);
  const sameDay = range.start === range.end;

  if (range.preset === "today") {
    return `Hari ini · ${dateFormatter.format(end)}`;
  }

  if (range.preset === "month") {
    return `Bulan ini · ${monthYearFormatter.format(end)}`;
  }

  if (sameDay) {
    return dateFormatter.format(end);
  }

  const sameMonth =
    start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();

  if (range.preset === "7d") {
    return sameMonth
      ? `7 hari terakhir · ${start.getDate()}–${dateFormatter.format(end)}`
      : `7 hari terakhir · ${dateFormatter.format(start)} – ${dateFormatter.format(end)}`;
  }

  return sameMonth
    ? `${start.getDate()}–${dateFormatter.format(end)}`
    : `${dateFormatter.format(start)} – ${dateFormatter.format(end)}`;
}

export function formatRangeShort(range: DateRange): string {
  if (!isRangeValid(range)) return "—";
  if (range.start === range.end) return shortDateFormatter.format(parseISODate(range.end));

  return `${shortDateFormatter.format(parseISODate(range.start))} – ${shortDateFormatter.format(
    parseISODate(range.end),
  )}`;
}

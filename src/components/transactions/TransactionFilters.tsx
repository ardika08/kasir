import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  RotateCcw,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";
import type { TransactionStatus } from "../../data/transactions";
import { isRangeValid, rangeDayCount } from "../../lib/date-range";
import { formatNumber } from "../../lib/format";
import {
  createTransactionPeriod,
  formatTransactionPeriod,
  type TransactionPeriod,
  type TransactionPeriodPreset,
} from "../../lib/transaction-period";

export type StatusFilter = "all" | TransactionStatus;

type TransactionFiltersProps = {
  status: StatusFilter;
  counts: Record<StatusFilter, number>;
  onStatusChange: (status: StatusFilter) => void;
  query: string;
  onQueryChange: (value: string) => void;
  period: TransactionPeriod;
  onPeriodChange: (period: TransactionPeriod) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
};

const statusOptions: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "completed", label: "Selesai" },
  { id: "open", label: "Open Bill" },
  { id: "voided", label: "Dibatalkan" },
];

const periodOptions: { id: TransactionPeriodPreset; label: string }[] = [
  { id: "all", label: "Semua waktu" },
  { id: "today", label: "Hari ini" },
  { id: "7d", label: "7 hari terakhir" },
  { id: "month", label: "Bulan ini" },
];

export default function TransactionFilters({
  status,
  counts,
  onStatusChange,
  query,
  onQueryChange,
  period,
  onPeriodChange,
  hasActiveFilters,
  onReset,
}: TransactionFiltersProps) {
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(period.start);
  const [draftEnd, setDraftEnd] = useState(period.end);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const openPeriod = () => {
    const fallback = createTransactionPeriod("7d");
    setDraftStart(period.start || fallback.start);
    setDraftEnd(period.end || fallback.end);
    setOpen((current) => !current);
  };

  const draftValid = isRangeValid({
    preset: "custom",
    start: draftStart,
    end: draftEnd,
  });

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2 card-shadow xl:flex-row xl:items-center xl:justify-between">
      <div className="scrollbar-thin flex items-center gap-0.5 overflow-x-auto">
        {statusOptions.map((option) => {
          const active = status === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onStatusChange(option.id)}
              aria-pressed={active}
              className={[
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] transition-colors sm:px-3",
                active
                  ? "bg-brand-soft font-semibold text-brand"
                  : "font-medium text-muted hover:bg-surface-muted hover:text-foreground",
              ].join(" ")}
            >
              {option.label}
              <span
                className={[
                  "rounded px-1 py-px text-[10.5px] font-medium tabular",
                  active ? "bg-brand/10 text-brand" : "bg-surface-muted text-muted",
                ].join(" ")}
              >
                {formatNumber(counts[option.id])}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:min-w-[15rem]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Cari nomor atau nama pelanggan…"
            className="h-9 w-full rounded-lg border border-line bg-surface-muted pl-9 pr-8 text-[12px] outline-none transition-colors placeholder:text-muted focus:border-brand/40 focus:bg-surface focus:ring-2 focus:ring-brand/10"
          />
          {query !== "" && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
              aria-label="Hapus pencarian"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div ref={wrapperRef} className="relative">
          <button
            type="button"
            onClick={openPeriod}
            aria-expanded={open}
            aria-haspopup="dialog"
            className="inline-flex h-9 max-w-[calc(100vw-2rem)] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[12px] font-medium text-foreground transition-colors hover:border-brand/30 hover:text-brand"
          >
            <CalendarDays className="size-3.5 shrink-0 text-brand" />
            <span className="truncate">{formatTransactionPeriod(period)}</span>
            <ChevronDown
              className={[
                "size-3 shrink-0 text-muted transition-transform",
                open ? "rotate-180" : "",
              ].join(" ")}
            />
          </button>

          {open && (
            <div
              role="dialog"
              aria-label="Pilih periode transaksi"
              className="absolute right-0 top-full z-40 mt-1.5 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-3 shadow-xl shadow-black/10 dark:shadow-black/40"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                Pilihan cepat
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {periodOptions.map((option) => {
                  const active = period.preset === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        onPeriodChange(createTransactionPeriod(option.id));
                        setOpen(false);
                      }}
                      className={[
                        "rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors",
                        active
                          ? "border-brand bg-brand-soft text-brand"
                          : "border-line bg-surface text-muted hover:border-brand/40 hover:text-brand",
                      ].join(" ")}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 border-t border-dashed border-line pt-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Rentang khusus
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-muted">Dari</span>
                    <input
                      type="date"
                      value={draftStart}
                      max={draftEnd || undefined}
                      onChange={(event) => setDraftStart(event.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-muted px-2 text-[11px] outline-none focus:border-brand focus:bg-surface focus:ring-2 focus:ring-brand/10"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-muted">Sampai</span>
                    <input
                      type="date"
                      value={draftEnd}
                      min={draftStart || undefined}
                      onChange={(event) => setDraftEnd(event.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-muted px-2 text-[11px] outline-none focus:border-brand focus:bg-surface focus:ring-2 focus:ring-brand/10"
                    />
                  </label>
                </div>

                {!draftValid && (
                  <p className="mt-1.5 flex items-start gap-1 text-[10.5px] font-medium text-danger">
                    <TriangleAlert className="mt-0.5 size-3 shrink-0" />
                    Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
                  </p>
                )}

                <p className="mt-1.5 text-[10.5px] text-muted">
                  {draftValid
                    ? `${rangeDayCount({ preset: "custom", start: draftStart, end: draftEnd })} hari dipilih`
                    : "Perbaiki rentang tanggal untuk melanjutkan."}
                </p>
              </div>

              <div className="mt-2.5 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-8 rounded-lg border border-line px-3 text-[10.5px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!draftValid}
                  onClick={() => {
                    onPeriodChange({ preset: "custom", start: draftStart, end: draftEnd });
                    setOpen(false);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand px-3 text-[10.5px] font-semibold text-white shadow-sm shadow-brand/20 transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                >
                  <Check className="size-3" strokeWidth={2.5} />
                  Terapkan
                </button>
              </div>
            </div>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <RotateCcw className="size-3.5" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

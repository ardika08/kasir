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
import type { TransactionStatus } from "../../lib/transactions-api";
import { isRangeValid, rangeDayCount } from "../../lib/date-range";
import { formatNumber } from "../../lib/format";
import {
  createTransactionPeriod,
  formatTransactionPeriod,
  type TransactionPeriod,
  type TransactionPeriodPreset,
} from "../../lib/transaction-period";
import { useFocusTrap } from "../../hooks/useFocusTrap";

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

type PeriodPopoverProps = {
  period: TransactionPeriod;
  draftStart: string;
  draftEnd: string;
  draftValid: boolean;
  onDraftStartChange: (value: string) => void;
  onDraftEndChange: (value: string) => void;
  onPeriodChange: (period: TransactionPeriod) => void;
  onClose: () => void;
};

function PeriodPopover({
  period,
  draftStart,
  draftEnd,
  draftValid,
  onDraftStartChange,
  onDraftEndChange,
  onPeriodChange,
  onClose,
}: PeriodPopoverProps) {
  const dialogRef = useFocusTrap<HTMLDivElement>();

  useEffect(() => {
    const first = dialogRef.current?.querySelector<HTMLElement>(
      "button:not([disabled])",
    );
    first?.focus();
  }, [dialogRef]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Pilih periode transaksi"
      className="absolute right-0 top-full z-40 mt-1.5 w-[min(20rem,calc(100vw-2rem))] rounded-[8px] border border-line bg-surface p-4 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.3)]"
    >
      <p className="text-[12px] font-bold text-muted">Pilihan cepat</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {periodOptions.map((option) => {
          const active = period.preset === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                onPeriodChange(createTransactionPeriod(option.id));
                onClose();
              }}
              className={[
                "h-11 rounded-[6px] border px-2 text-[13px] font-semibold transition-colors",
                active
                  ? "border-brand bg-brand-soft text-brand"
                  : "border-line bg-surface text-muted hover:bg-surface-muted hover:text-foreground",
              ].join(" ")}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <p className="text-[12px] font-bold text-muted">Rentang khusus</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[13px] font-medium text-muted">Dari</span>
            <input
              type="date"
              value={draftStart}
              max={draftEnd || undefined}
              onChange={(event) => onDraftStartChange(event.target.value)}
              className="mt-1 h-11 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface px-2.5 text-[15px] outline-none focus:border-brand focus-visible:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-muted">Sampai</span>
            <input
              type="date"
              value={draftEnd}
              min={draftStart || undefined}
              onChange={(event) => onDraftEndChange(event.target.value)}
              className="mt-1 h-11 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface px-2.5 text-[15px] outline-none focus:border-brand focus-visible:outline-none"
            />
          </label>
        </div>

        {!draftValid && (
          <p className="mt-2 flex items-start gap-1.5 text-[13px] font-semibold text-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
          </p>
        )}

        <p className="mt-2 text-[13px] text-muted">
          {draftValid
            ? `${rangeDayCount({ preset: "custom", start: draftStart, end: draftEnd })} hari dipilih`
            : "Perbaiki rentang tanggal untuk melanjutkan."}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-[6px] border border-line px-3 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={!draftValid}
          onClick={() => {
            onPeriodChange({ preset: "custom", start: draftStart, end: draftEnd });
            onClose();
          }}
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-3.5 text-[14px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Check className="size-4" strokeWidth={2.5} aria-hidden />
          Terapkan
        </button>
      </div>
    </div>
  );
}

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
  const searchRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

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
    <div className="flex flex-col gap-2 border-b border-line pb-4 xl:flex-row xl:items-center xl:justify-between xl:pb-0">
      <div className="grid grid-cols-2 gap-x-1 sm:flex sm:items-center sm:gap-1">
        {statusOptions.map((option) => {
          const active = status === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onStatusChange(option.id)}
              aria-pressed={active}
              className={[
                "inline-flex h-11 min-w-0 items-center justify-between gap-2 rounded-t-[6px] border-b-[3px] px-3 text-[15px] transition-colors sm:shrink-0 sm:justify-start",
                active
                  ? "border-brand font-bold text-brand"
                  : "border-transparent font-medium text-muted hover:bg-surface-muted hover:text-foreground",
              ].join(" ")}
            >
              <span className="truncate">{option.label}</span>
              <span
                className={[
                  "shrink-0 rounded-md px-1.5 py-px text-[12px] font-semibold tabular",
                  active ? "bg-brand-soft text-brand" : "bg-surface-muted text-muted",
                ].join(" ")}
              >
                {formatNumber(counts[option.id])}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
        <div className="relative w-full min-w-0 sm:min-w-[17rem] sm:flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Cari nomor / pelanggan"
            aria-keyshortcuts="/"
            className="h-11 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface pl-11 pr-11 text-[16px] outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none"
          />
          {query !== "" && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
              aria-label="Hapus pencarian"
            >
              <X className="size-[18px]" />
            </button>
          )}
        </div>

        <div ref={wrapperRef} className="relative w-full sm:w-auto">
          <button
            type="button"
            onClick={openPeriod}
            aria-expanded={open}
            aria-haspopup="dialog"
            className="inline-flex h-11 w-full max-w-[calc(100vw-2rem)] items-center gap-2 rounded-[6px] border border-line bg-surface px-3 text-[15px] font-medium text-foreground transition-colors hover:bg-surface-muted sm:w-auto"
          >
            <CalendarDays className="size-[18px] shrink-0 text-muted" aria-hidden />
            <span className="truncate">{formatTransactionPeriod(period)}</span>
            <ChevronDown
              className={[
                "size-4 shrink-0 text-muted transition-transform",
                open ? "rotate-180" : "",
              ].join(" ")}
              aria-hidden
            />
          </button>

          {open && (
            <PeriodPopover
              period={period}
              draftStart={draftStart}
              draftEnd={draftEnd}
              draftValid={draftValid}
              onDraftStartChange={setDraftStart}
              onDraftEndChange={setDraftEnd}
              onPeriodChange={onPeriodChange}
              onClose={() => setOpen(false)}
            />
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] px-2.5 text-[14px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <RotateCcw className="size-4" aria-hidden />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

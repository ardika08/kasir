import { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ChevronDown, TriangleAlert } from "lucide-react";
import {
  createRange,
  formatRangeLabel,
  isRangeValid,
  rangeDayCount,
  type DateRange,
  type DateRangePreset,
} from "../../lib/date-range";

type PeriodPickerProps = {
  value: DateRange;
  onChange: (range: DateRange) => void;
};

const quickOptions: { id: DateRangePreset; label: string }[] = [
  { id: "today", label: "Hari ini" },
  { id: "7d", label: "7 hari terakhir" },
  { id: "month", label: "Bulan ini" },
];

export default function PeriodPicker({ value, onChange }: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(value.start);
  const [draftEnd, setDraftEnd] = useState(value.end);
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

  const openPicker = () => {
    setDraftStart(value.start);
    setDraftEnd(value.end);
    setOpen((current) => !current);
  };

  const applyPreset = (preset: DateRangePreset) => {
    onChange(createRange(preset));
    setOpen(false);
  };

  const draftRange: DateRange = { preset: "custom", start: draftStart, end: draftEnd };
  const draftValid = isRangeValid(draftRange);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={openPicker}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex h-10 max-w-[calc(100vw-2rem)] items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-[13px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
      >
        <CalendarDays className="size-4 shrink-0 text-brand" />
        <span className="truncate">{formatRangeLabel(value)}</span>
        <ChevronDown
          className={[
            "size-3.5 shrink-0 text-muted transition-transform",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pilih rentang tanggal"
          className="absolute right-0 top-full z-40 mt-1.5 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-3 shadow-xl shadow-black/10 dark:shadow-black/40"
        >
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
            Pilihan cepat
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-1">
            {quickOptions.map((option) => {
              const active = value.preset === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => applyPreset(option.id)}
                  className={[
                    "rounded-lg border px-1.5 py-1.5 text-[12px] font-semibold transition-colors",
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
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
              Rentang khusus
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[12px] font-medium text-muted">Dari</span>
                <input
                  type="date"
                  value={draftStart}
                  max={draftEnd || undefined}
                  onChange={(event) => setDraftStart(event.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-muted px-2 text-[12.5px] outline-none focus:border-brand focus:bg-surface focus:ring-3 focus:ring-brand/15"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-muted">Sampai</span>
                <input
                  type="date"
                  value={draftEnd}
                  min={draftStart || undefined}
                  onChange={(event) => setDraftEnd(event.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-muted px-2 text-[12.5px] outline-none focus:border-brand focus:bg-surface focus:ring-3 focus:ring-brand/15"
                />
              </label>
            </div>

            {!draftValid && (
              <p className="mt-1.5 flex items-start gap-1 text-[12px] font-medium text-danger">
                <TriangleAlert className="mt-0.5 size-3 shrink-0" />
                Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
              </p>
            )}

            <p className="mt-1.5 text-[12px] text-muted">
              {draftValid
                ? `${rangeDayCount(draftRange)} hari dipilih`
                : "Perbaiki rentang tanggal untuk melanjutkan."}
            </p>
          </div>

          <div className="mt-2.5 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-8 rounded-lg border border-line px-3 text-[12px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!draftValid}
              onClick={() => {
                onChange({ preset: "custom", start: draftStart, end: draftEnd });
                setOpen(false);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand px-3 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              <Check className="size-3" strokeWidth={3} />
              Terapkan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

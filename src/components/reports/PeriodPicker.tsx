import { useEffect, useRef, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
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
  { id: "7d", label: "7 hari" },
  { id: "month", label: "Bulan ini" },
];

type CustomRangeDialogProps = {
  value: DateRange;
  onApply: (range: DateRange) => void;
  onClose: () => void;
};

function CustomRangeDialog({ value, onApply, onClose }: CustomRangeDialogProps) {
  const [draftStart, setDraftStart] = useState(value.start);
  const [draftEnd, setDraftEnd] = useState(value.end);
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const startInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    startInputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const draftRange: DateRange = { preset: "custom", start: draftStart, end: draftEnd };
  const draftValid = isRangeValid(draftRange);
  const errorId = "period-picker-error";

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="period-picker-title"
      className="absolute right-0 top-full z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-[8px] border border-line bg-surface p-4 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)]"
    >
      <p id="period-picker-title" className="text-[13px] font-semibold text-foreground">
        {formatRangeLabel(draftRange)}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-[12px] font-semibold text-muted">Dari</span>
          <input
            ref={startInputRef}
            type="date"
            value={draftStart}
            max={draftEnd || undefined}
            onChange={(event) => setDraftStart(event.target.value)}
            aria-invalid={!draftValid}
            aria-describedby={!draftValid ? errorId : undefined}
            className="mt-1 h-11 w-full rounded-[6px] border border-line bg-surface px-2.5 text-[14px] tabular outline-none focus:border-brand aria-[invalid=true]:border-danger"
          />
        </label>
        <label className="block">
          <span className="text-[12px] font-semibold text-muted">Sampai</span>
          <input
            type="date"
            value={draftEnd}
            min={draftStart || undefined}
            onChange={(event) => setDraftEnd(event.target.value)}
            aria-invalid={!draftValid}
            aria-describedby={!draftValid ? errorId : undefined}
            className="mt-1 h-11 w-full rounded-[6px] border border-line bg-surface px-2.5 text-[14px] tabular outline-none focus:border-brand aria-[invalid=true]:border-danger"
          />
        </label>
      </div>

      {!draftValid && (
        <p
          id={errorId}
          role="alert"
          className="mt-2 flex items-start gap-1.5 text-[13px] font-medium text-danger"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
        </p>
      )}

      <p className="mt-2 text-[13px] text-muted">
        {draftValid
          ? `${rangeDayCount(draftRange)} hari dipilih`
          : "Perbaiki rentang tanggal untuk melanjutkan."}
      </p>

      <div className="mt-3 flex items-center justify-end gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-[6px] border border-line bg-surface px-4 text-[14px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={!draftValid}
          onClick={() => onApply({ preset: "custom", start: draftStart, end: draftEnd })}
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Check className="size-3.5" strokeWidth={2.6} aria-hidden />
          Terapkan
        </button>
      </div>
    </div>
  );
}

export default function PeriodPicker({ value, onChange }: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  const applyPreset = (preset: DateRangePreset) => {
    onChange(createRange(preset));
    setOpen(false);
  };

  const customActive = value.preset === "custom";

  const tabClass = (active: boolean) =>
    [
      "-mb-px inline-flex h-11 shrink-0 items-center border-b-[3px] px-3 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px]",
      active
        ? "border-brand font-bold text-brand"
        : "border-transparent font-medium text-muted hover:text-foreground",
    ].join(" ");

  return (
    <div ref={wrapperRef} className="relative border-b border-line">
      <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {quickOptions.map((option) => {
          const active = value.preset === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => applyPreset(option.id)}
              aria-pressed={active}
              className={tabClass(active)}
            >
              {option.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-pressed={customActive}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={tabClass(customActive)}
        >
          Kustom
        </button>
      </div>

      {open && (
        <CustomRangeDialog
          value={value}
          onApply={(range) => {
            onChange(range);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

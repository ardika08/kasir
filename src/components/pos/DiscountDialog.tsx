import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BadgePercent, Check, Trash2, X } from "lucide-react";
import {
  calculateDiscountAmount,
  type DiscountType,
  type LineDiscount,
} from "../../lib/cart";
import { formatRupiah } from "../../lib/format";
import { useFocusTrap } from "../../hooks/useFocusTrap";

type DiscountDialogProps = {
  title: string;
  subtitle: string;
  targetIcon: ReactNode;
  targetLabel: string;
  targetMeta: string;
  base: number;
  initialDiscount?: LineDiscount | null;
  netLabel: string;
  onSave: (discount: LineDiscount | null) => void;
  onClose: () => void;
};

const percentPresets = [5, 10, 20, 50];

const DISCOUNT_TYPE_STORAGE_KEY = "kasirpro:discount-type:v1";

function loadLastType(): DiscountType | null {
  try {
    const raw = window.localStorage.getItem(DISCOUNT_TYPE_STORAGE_KEY);
    return raw === "percent" ? "percent" : raw === "nominal" ? "nominal" : null;
  } catch {
    return null;
  }
}

function rememberType(type: DiscountType): void {
  try {
    window.localStorage.setItem(DISCOUNT_TYPE_STORAGE_KEY, type);
  } catch {
    // Penyimpanan diblokir (mode privat) — abaikan agar UI tetap jalan.
  }
}

export default function DiscountDialog({
  title,
  subtitle,
  targetIcon,
  targetLabel,
  targetMeta,
  base,
  initialDiscount,
  netLabel,
  onSave,
  onClose,
}: DiscountDialogProps) {
  const [type, setType] = useState<DiscountType>(() => initialDiscount?.type ?? loadLastType() ?? "nominal");
  const [value, setValue] = useState(initialDiscount ? String(initialDiscount.value) : "");

  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useFocusTrap<HTMLFormElement>();

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    inputRef.current?.focus();
    inputRef.current?.select();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const numericValue = value.trim() === "" ? 0 : Number(value);
  const isNumeric = Number.isFinite(numericValue);

  let error: string | null = null;

  if (value.trim() !== "") {
    if (!isNumeric || numericValue <= 0) {
      error = "Masukkan nilai diskon lebih dari 0.";
    } else if (type === "percent" && numericValue > 100) {
      error = "Persen diskon maksimal 100%.";
    } else if (type === "nominal" && numericValue > base) {
      error = `Diskon melebihi batas ${formatRupiah(base)}.`;
    }
  }

  const previewAmount =
    error || value.trim() === ""
      ? 0
      : calculateDiscountAmount(base, { type, value: numericValue });

  // F6: bila nominal 1–100 & basis > 0, tampilkan saran "Maksud X%?"
  const suggestPercent =
    !error && type === "nominal" && isNumeric && numericValue >= 1 && numericValue <= 100 && base > 0
      ? numericValue
      : null;

  // F9: kebalikan dari saran di atas — di mode Persen, nilai > 100 yang masih
  // muat sebagai Rupiah hampir pasti maksudnya nominal (mis. "5000" = Rp5.000).
  const suggestNominal =
    type === "percent" &&
    isNumeric &&
    numericValue > 100 &&
    numericValue <= base
      ? numericValue
      : null;

  const net = base - previewAmount;
  const hasExisting = Boolean(initialDiscount);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    if (value.trim() === "") {
      onSave(null);
      return;
    }

    if (error) return;

    rememberType(type);
    onSave({ type, value: type === "nominal" ? Math.round(numericValue) : numericValue });
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="discount-title"
        onSubmit={handleSubmit}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <BadgePercent className="size-5" />
            </span>
            <div>
              <h2 id="discount-title" className="text-[14.5px] font-semibold leading-tight">
                {title}
              </h2>
              <p className="text-[12.5px] text-muted">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface-muted p-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface text-xl">
              {targetIcon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold">{targetLabel}</p>
              <p className="text-[12.5px] text-muted tabular">{targetMeta}</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-muted p-1">
            <button
              type="button"
              onClick={() => {
                setType("nominal");
                rememberType("nominal");
                window.setTimeout(() => inputRef.current?.focus(), 0);
              }}
              className={[
                "h-8 rounded-lg text-[12.5px] font-semibold transition-colors",
                type === "nominal"
                  ? "bg-surface text-brand shadow-sm"
                  : "text-muted hover:text-foreground",
              ].join(" ")}
            >
              Nominal (Rp)
            </button>
            <button
              type="button"
              onClick={() => {
                setType("percent");
                rememberType("percent");
                window.setTimeout(() => inputRef.current?.focus(), 0);
              }}
              className={[
                "h-8 rounded-lg text-[12.5px] font-semibold transition-colors",
                type === "percent"
                  ? "bg-surface text-brand shadow-sm"
                  : "text-muted hover:text-foreground",
              ].join(" ")}
            >
              Persen (%)
            </button>
          </div>

          <label htmlFor="discount-value" className="mt-3 block text-[12.5px] font-semibold text-muted">
            Nilai diskon
          </label>
          <div className="relative mt-1.5">
            {type === "nominal" ? (
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14.5px] font-semibold text-muted">
                Rp
              </span>
            ) : null}
            <input
              id="discount-value"
              ref={inputRef}
              type="number"
              inputMode="decimal"
              min={0}
              max={type === "percent" ? 100 : base}
              step={type === "percent" ? 0.5 : 500}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={type === "percent" ? "10" : "5000"}
              className={[
                "h-11 w-full rounded-xl border bg-surface-muted text-[14.5px] font-semibold tabular outline-none transition-colors focus:bg-surface focus:ring-3",
                type === "nominal" ? "pl-9 pr-3" : "pl-3 pr-8",
                error
                  ? "border-danger focus:border-danger focus:ring-danger/15"
                  : "border-line focus:border-brand focus:ring-brand/15",
              ].join(" ")}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "discount-error" : undefined}
            />
            {type === "percent" ? (
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14.5px] font-semibold text-muted">
                %
              </span>
            ) : null}
          </div>

          {error ? (
            <p id="discount-error" className="mt-1.5 text-[12.5px] font-medium text-danger">
              {error}
            </p>
          ) : (
            <p className="mt-1.5 text-[12px] text-muted">
              {type === "percent"
                ? "Maksimal 100% dari nilai di atas."
                : `Maksimal ${formatRupiah(base)}.`}
            </p>
          )}

          {suggestPercent !== null && (
            <p className="mt-1.5 flex items-center gap-2 text-[12.5px] font-medium text-foreground">
              <span>Maksud {suggestPercent}%?</span>
              <button
                type="button"
                onClick={() => {
                  setValue(String(suggestPercent));
                  setType("percent");
                  rememberType("percent");
                  inputRef.current?.focus();
                }}
                className="inline-flex min-h-11 items-center rounded-lg border border-brand/30 bg-brand-soft px-2.5 text-[12px] font-semibold text-brand transition-colors hover:bg-brand/10"
              >
                Ya, {suggestPercent}%
              </button>
            </p>
          )}

          {suggestNominal !== null && (
            <p className="mt-1.5 flex items-center gap-2 text-[12.5px] font-medium text-foreground">
              <span>Maksud {formatRupiah(suggestNominal)}?</span>
              <button
                type="button"
                onClick={() => {
                  setType("nominal");
                  rememberType("nominal");
                  inputRef.current?.focus();
                }}
                className="inline-flex min-h-11 items-center rounded-lg border border-brand/30 bg-brand-soft px-2.5 text-[12px] font-semibold text-brand transition-colors hover:bg-brand/10"
              >
                Ya, {formatRupiah(suggestNominal)}
              </button>
            </p>
          )}

          {type === "percent" && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {percentPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setValue(String(preset));
                    inputRef.current?.focus();
                  }}
                  className="rounded-full border border-line bg-surface px-2.5 py-1 text-[12px] font-semibold text-muted transition-colors hover:border-brand/40 hover:text-brand"
                >
                  {preset}%
                </button>
              ))}
            </div>
          )}

          <div className="mt-3.5 space-y-1.5 rounded-xl border border-dashed border-line bg-surface-muted/60 p-3 text-[13px]">
            <div className="flex items-center justify-between text-muted">
              <span>Potongan</span>
              <span className="font-semibold text-success tabular">
                {previewAmount > 0 ? `−${formatRupiah(previewAmount)}` : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold">{netLabel}</span>
              <span className="text-[14.5px] font-semibold text-brand tabular">{formatRupiah(net)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-line px-4 py-3">
          {hasExisting && (
            <button
              type="button"
              onClick={() => onSave(null)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-semibold text-danger transition-colors hover:bg-danger-soft"
            >
              <Trash2 className="size-3.5" />
              Hapus
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-xl border border-line px-3.5 text-[12.5px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={Boolean(error)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              <Check className="size-3.5" strokeWidth={2.5} />
              Simpan
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

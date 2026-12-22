import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Trash2, X } from "lucide-react";
import {
  calculateDiscountAmount,
  type DiscountType,
  type LineDiscount,
} from "../../lib/cart";
import { formatNumber, formatRupiah } from "../../lib/format";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { lockBodyScroll } from "../../lib/scroll-lock";

type DiscountDialogProps = {
  context: "item" | "order";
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

const suggestionPrimary =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-brand/30 bg-brand-soft px-3 text-[14px] font-semibold text-brand transition-colors hover:bg-brand/10";
const suggestionSecondary =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-line px-3 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted";

const discountTypeStorageKey = (context: DiscountDialogProps["context"]) => `kasirpro:discount-type:${context}:v1`;

function loadLastType(context: DiscountDialogProps["context"]): DiscountType | null {
  try {
    const raw = window.localStorage.getItem(discountTypeStorageKey(context));
    return raw === "percent" ? "percent" : raw === "nominal" ? "nominal" : null;
  } catch {
    return null;
  }
}

function persistType(context: DiscountDialogProps["context"], type: DiscountType): void {
  try {
    window.localStorage.setItem(discountTypeStorageKey(context), type);
  } catch {
    // Penyimpanan diblokir (mode privat) — abaikan agar UI tetap jalan.
  }
}

export default function DiscountDialog({
  context,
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
  const rememberType = (type: DiscountType) => persistType(context, type);
  const [type, setType] = useState<DiscountType>(() => initialDiscount?.type ?? loadLastType(context) ?? "nominal");
  const [value, setValue] = useState(initialDiscount ? String(initialDiscount.value) : "");

  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useFocusTrap<HTMLFormElement>();
  const [nominalConfirmationValue, setNominalConfirmationValue] = useState<string | null>(null);

  useEffect(() => {
    const releaseScrollLock = lockBodyScroll();

    inputRef.current?.focus();
    inputRef.current?.select();

    return () => {
      releaseScrollLock();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (value !== "" && (value !== String(initialDiscount?.value ?? "") || type !== initialDiscount?.type)) {
        setValue("");
        setNominalConfirmationValue(null);
        inputRef.current?.focus();
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [value, type, initialDiscount, onClose]);

  // Persen boleh memakai koma Indonesia ("2,5"); nominal tetap bilangan bulat.
  const normalizedInput = value.trim().replace(",", ".");
  const numericValue = normalizedInput === "" ? 0 : Number(normalizedInput);
  const isNumeric =
    normalizedInput !== "" && Number.isFinite(numericValue) && !/[eE+-]/.test(normalizedInput);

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
    !error && type === "nominal" && isNumeric && numericValue >= 1 && numericValue <= 100 && base > 100
      ? numericValue
      : null;
  const needsNominalConfirmation = suggestPercent !== null && nominalConfirmationValue !== value;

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
  // F21: nilai yang sudah diubah tidak boleh hilang karena klik scrim (sama dengan Pembayaran).
  const changed =
    value !== (initialDiscount ? String(initialDiscount.value) : "") ||
    (initialDiscount != null && type !== initialDiscount.type);
  // F17: Rupiah tampil dengan titik ribuan; state tetap digit saja.
  const displayValue = type === "nominal" && /^\d+$/.test(value) ? formatNumber(Number(value)) : value;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    if (value.trim() === "") {
      onSave(null);
      return;
    }

    if (error) return;

    if (suggestPercent !== null && nominalConfirmationValue !== value) {
      // Fokus tetap di input: Enter kedua = memang mau Rp kecil; pilihan
      // [Rp] / [%] di bawah hanya bereaksi saat diklik/diaktifkan sendiri.
      setNominalConfirmationValue(value);
      return;
    }

    rememberType(type);
    onSave({ type, value: type === "nominal" ? Math.round(numericValue) : numericValue });
  };

  const applyPercentSuggestion = (percentValue: number) => {
    setValue(String(percentValue));
    setType("percent");
    rememberType("percent");
    setNominalConfirmationValue(null);
    inputRef.current?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !changed) onClose();
      }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="discount-title"
        onSubmit={handleSubmit}
        className="w-full max-w-sm overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="discount-title" className="text-[18px] font-bold leading-tight">
              {title}
            </h2>
            <p className="text-[13px] text-muted">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-2.5 border-y border-line py-2.5">
            <span className="shrink-0 text-muted" aria-hidden>
              {targetIcon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{targetLabel}</p>
              <p className="text-[13px] text-muted tabular">{targetMeta}</p>
            </div>
          </div>

          <div
            className="mt-3 grid grid-cols-2 gap-1 rounded-[6px] border border-line bg-surface-muted p-1"
            role="radiogroup"
            aria-label="Jenis diskon"
          >
            <button
              type="button"
              role="radio"
              aria-checked={type === "nominal"}
              onClick={() => {
                setType("nominal");
                setNominalConfirmationValue(null);
                rememberType("nominal");
                window.setTimeout(() => inputRef.current?.focus(), 0);
              }}
              className={[
                "h-11 rounded-[4px] text-[14px] font-semibold transition-colors",
                type === "nominal"
                  ? "bg-brand-soft text-brand"
                  : "text-muted hover:text-foreground",
              ].join(" ")}
            >
              Nominal (Rp)
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={type === "percent"}
              onClick={() => {
                setType("percent");
                setNominalConfirmationValue(null);
                rememberType("percent");
                window.setTimeout(() => inputRef.current?.focus(), 0);
              }}
              className={[
                "h-11 rounded-[4px] text-[14px] font-semibold transition-colors",
                type === "percent"
                  ? "bg-brand-soft text-brand"
                  : "text-muted hover:text-foreground",
              ].join(" ")}
            >
              Persen (%)
            </button>
          </div>

          <label htmlFor="discount-value" className="mt-3 block text-[14px] font-semibold text-muted">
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
              type="text"
              inputMode={type === "percent" ? "decimal" : "numeric"}
              min={0}
              max={type === "percent" ? 100 : base}
              step={type === "percent" ? 0.5 : 500}
              value={displayValue}
              onChange={(event) => {
                setNominalConfirmationValue(null);
                setValue(
                  type === "percent"
                    ? event.target.value.replace(/[^\d.,]/g, "")
                    : event.target.value.replace(/\D/g, "").slice(0, 12).replace(/^0+(?=\d)/, ""),
                );
              }}
              placeholder={type === "percent" ? "contoh 10" : "contoh 5.000"}
              className={[
                "h-11 w-full rounded-[6px] border bg-surface-muted text-[16px] font-semibold tabular outline-none transition-colors placeholder:font-normal placeholder:text-muted/70 focus:bg-surface focus-visible:outline-none",
                type === "nominal" ? "pl-9 pr-3" : "pl-3 pr-8",
                error
                  ? "border-danger focus:border-danger"
                  : "border-line focus:border-brand",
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
            <p id="discount-error" className="mt-1.5 text-[13px] font-medium text-danger">
              {error}
            </p>
          ) : (
            <p className="mt-1.5 text-[13px] text-muted">
              {type === "percent"
                ? "Maksimal 100% dari nilai di atas."
                : `Maksimal ${formatRupiah(base)}.`}
            </p>
          )}

          {suggestPercent !== null && (
            <div className="mt-2 text-[13px] font-medium text-foreground">
              <p>
                {needsNominalConfirmation
                  ? `Maksud ${suggestPercent}%?`
                  : `Rp${suggestPercent} atau ${suggestPercent}%? Tekan Enter lagi untuk Rp${suggestPercent}.`}
              </p>
              {/* Penekanan mengikuti Enter: sebelum Enter pertama sarannya "%";
                  setelah Enter pertama, Enter berikutnya = Rp, jadi tombol Rp yang
                  ditekankan dan diberi kbd Enter. */}
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    rememberType("nominal");
                    onSave({ type: "nominal", value: Math.round(suggestPercent) });
                  }}
                  className={needsNominalConfirmation ? suggestionSecondary : suggestionPrimary}
                >
                  Tetap Rp{suggestPercent}
                  {!needsNominalConfirmation && (
                    <kbd aria-hidden className="hidden rounded-[4px] border border-current/40 px-1 text-[12px] font-semibold sm:inline">
                      Enter
                    </kbd>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => applyPercentSuggestion(suggestPercent)}
                  className={needsNominalConfirmation ? suggestionPrimary : suggestionSecondary}
                >
                  Ya, {suggestPercent}%
                </button>
              </div>
            </div>
          )}

          {suggestNominal !== null && (
            <p className="mt-1.5 flex items-center gap-2 text-[13px] font-medium text-foreground">
              <span>Maksud {formatRupiah(suggestNominal)}?</span>
              <button
                type="button"
                onClick={() => {
                  setType("nominal");
                  rememberType("nominal");
                  inputRef.current?.focus();
                }}
                className="inline-flex min-h-11 items-center rounded-[6px] border border-brand/30 bg-brand-soft px-2.5 text-[14px] font-semibold text-brand transition-colors hover:bg-brand/10"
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
                  className="inline-flex h-11 min-w-11 items-center justify-center rounded-[6px] border border-line bg-surface px-2.5 text-[14px] font-semibold text-muted transition-colors hover:border-brand/40 hover:text-brand"
                >
                  {preset}%
                </button>
              ))}
            </div>
          )}

          <div className="mt-3.5 divide-y divide-line border-y border-line text-[13px]">
            <div className="flex items-center justify-between py-2 text-muted">
              <span>Potongan</span>
              <span className="font-semibold text-success tabular">
                {previewAmount > 0 ? `−${formatRupiah(previewAmount)}` : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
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
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] px-2.5 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft"
            >
              <Trash2 className="size-3.5" />
              Hapus
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={Boolean(error)}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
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

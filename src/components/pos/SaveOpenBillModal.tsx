import { useEffect, useRef, useState, type FormEvent } from "react";
import { ReceiptText, User, X } from "lucide-react";
import { formatNumber, formatRupiah } from "../../lib/format";
import { useFocusTrap } from "../../hooks/useFocusTrap";

type SaveOpenBillModalProps = {
  total: number;
  itemCount: number;
  onSave: (customerName: string) => void;
  onClose: () => void;
  /** Nama bill aktif saat menyimpan ulang Open Bill yang sedang dilanjutkan. */
  initialCustomerName?: string;
};

export default function SaveOpenBillModal({
  total,
  itemCount,
  onSave,
  onClose,
  initialCustomerName = "",
}: SaveOpenBillModalProps) {
  const [customerName, setCustomerName] = useState(initialCustomerName);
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

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSave(customerName.trim());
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
        aria-labelledby="open-bill-title"
        onSubmit={handleSubmit}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <ReceiptText className="size-5" />
            </span>
            <div>
              <h2 id="open-bill-title" className="text-[14.5px] font-semibold leading-tight">
                Simpan Open Bill
              </h2>
              <p className="text-[12.5px] text-muted">Lanjutkan tagihan ini kapan saja.</p>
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
          <label htmlFor="customer-name" className="text-[12.5px] font-semibold text-muted">
            Nama pelanggan <span className="font-normal">(opsional)</span>
          </label>
          <div className="relative mt-1.5">
            <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              id="customer-name"
              ref={inputRef}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              maxLength={60}
              placeholder="Contoh: Bu Sari"
              className="h-11 w-full rounded-xl border border-line bg-surface-muted pl-9 pr-3 text-[14.5px] outline-none transition-colors placeholder:text-muted focus:border-brand focus:bg-surface focus:ring-3 focus:ring-brand/15"
            />
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            Nama membantu menemukan tagihan ini di daftar Open Bill. Boleh dikosongkan.
          </p>

          <div className="mt-3.5 space-y-1.5 rounded-xl border border-dashed border-line bg-surface-muted/60 p-3 text-[13px]">
            <div className="flex items-center justify-between text-muted">
              <span>Jumlah item</span>
              <span className="font-semibold text-foreground tabular">
                {formatNumber(itemCount)} item
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-dashed border-line pt-1.5">
              <span className="font-semibold">Total tagihan</span>
              <span className="text-[14.5px] font-semibold text-brand tabular">
                {formatRupiah(total)}
              </span>
            </div>
          </div>

          <p className="mt-2 text-[12px] text-muted">
            Tagihan tersimpan di perangkat dan tetap bisa dibuka saat offline.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-line px-3.5 text-[12.5px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            Batal
          </button>
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <ReceiptText className="size-3.5" />
            Simpan Bill
          </button>
        </div>
      </form>
    </div>
  );
}

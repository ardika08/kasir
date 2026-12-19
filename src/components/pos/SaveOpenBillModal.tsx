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
  /** True bila sedang memperbarui Open Bill yang aktif (bukan menyimpan baru). */
  isUpdating?: boolean;
};

export default function SaveOpenBillModal({
  total,
  itemCount,
  onSave,
  onClose,
  initialCustomerName = "",
  isUpdating = false,
}: SaveOpenBillModalProps) {
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useFocusTrap<HTMLFormElement>();

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";


    inputRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (customerName !== "" && customerName !== initialCustomerName) {
        setCustomerName("");
        inputRef.current?.focus();
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [customerName, initialCustomerName, onClose]);

  // F5: status "memperbarui" ditentukan dari bill aktif, bukan dari nama yang
  // tidak kosong — bill tanpa nama yang dilanjutkan tetap "Perbarui".
  const actionLabel = isUpdating ? "Perbarui Open Bill" : "Simpan ke Open Bill";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSave(customerName.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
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
        className="w-full max-w-sm overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="open-bill-title" className="text-[18px] font-bold leading-tight">
              {actionLabel}
            </h2>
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
          <label htmlFor="customer-name" className="text-[14px] font-semibold text-muted">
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
              className="h-11 w-full rounded-[6px] border border-line bg-surface-muted pl-9 pr-3 text-[16px] outline-none transition-colors placeholder:text-muted focus:border-brand focus:bg-surface"
            />
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Nama membantu menemukan pesanan di daftar Open Bill.
          </p>

          <div className="mt-3.5 divide-y divide-line border-y border-line text-[13px]">
            <div className="flex items-center justify-between py-2 text-muted">
              <span>Jumlah barang</span>
              <span className="font-semibold text-foreground tabular">
                {formatNumber(itemCount)} barang
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="font-semibold">Total tagihan</span>
              <span className="text-[14.5px] font-semibold text-brand tabular">
                {formatRupiah(total)}
              </span>
            </div>
          </div>

        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            Batal
          </button>
          <button
            type="submit"
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <ReceiptText className="size-3.5" />
            {actionLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

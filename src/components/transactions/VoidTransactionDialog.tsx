import { useEffect, useRef, useState, type FormEvent } from "react";
import { TriangleAlert, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";

type VoidTransactionDialogProps = {
  transactionNumber: string;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
};

export default function VoidTransactionDialog({
  transactionNumber,
  submitting,
  error,
  onClose,
  onConfirm,
}: VoidTransactionDialogProps) {
  const [reason, setReason] = useState("");
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const trimmedReason = reason.trim();

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    textareaRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (submitting || trimmedReason === "") return;
    onConfirm(trimmedReason);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="void-transaction-title"
        className="w-full max-w-md rounded-[8px] border border-line bg-surface p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="void-transaction-title" className="text-[18px] font-bold leading-tight">
              Batalkan Transaksi
            </h2>
            <p className="mt-1 text-[14px] leading-relaxed text-muted">
              Transaksi <span className="font-semibold text-foreground tabular">{transactionNumber}</span>{" "}
              akan ditandai dibatalkan. Stok produk dikembalikan sekali dan transaksi tidak
              dihitung dalam omzet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
            aria-label="Tutup dialog"
          >
            <X className="size-[18px]" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4">
          <label className="block">
            <span className="text-[13px] font-semibold text-foreground">
              Alasan pembatalan <span className="text-danger">*</span>
            </span>
            <textarea
              ref={textareaRef}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              rows={3}
              required
              placeholder="Contoh: salah input pesanan"
              className="mt-1.5 w-full resize-none rounded-[6px] border-[1.5px] border-foreground/80 bg-surface px-3 py-2.5 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none"
            />
          </label>
          <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-muted">
            <p>
              {reason.length > 0 && trimmedReason === ""
                ? "Alasan tidak boleh hanya spasi."
                : "Tulis alasan pembatalan untuk mengaktifkan tombol."}
            </p>
            <p className="shrink-0 tabular">{trimmedReason.length}/500</p>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-2 flex items-start gap-1.5 rounded-[6px] border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] font-semibold text-danger"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex h-11 items-center rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:opacity-50"
            >
              Kembali
            </button>
            <button
              type="submit"
              disabled={submitting || trimmedReason === ""}
              className="inline-flex h-11 items-center rounded-[6px] bg-danger px-4 text-[14px] font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Membatalkan…" : "Ya, Batalkan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

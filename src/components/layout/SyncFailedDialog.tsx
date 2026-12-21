import { useEffect, useRef, useState } from "react";
import { AlertTriangle, RotateCcw, Trash2, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { formatDateTime, formatRupiah } from "../../lib/format";
import { translateSyncError } from "../../lib/sync-errors";
import { removeSyncItem, updateSyncItem, type SyncQueueItem } from "../../lib/sync-queue";
import { triggerSync } from "../../lib/sync-engine";
import ConfirmDialog from "../ui/ConfirmDialog";

type SyncFailedDialogProps = {
  onClose: () => void;
};

function payloadNumber(item: SyncQueueItem): string {
  const number = item.payload?.number;
  return typeof number === "string" && number.trim() !== "" ? number.trim() : "Tanpa nomor";
}

function payloadTotal(item: SyncQueueItem): number {
  const total = Number(item.payload?.total);
  return Number.isFinite(total) ? total : 0;
}

function isOpenBillItem(item: SyncQueueItem): boolean {
  return item.type !== "transaction";
}

function itemErrorSubject(item: SyncQueueItem): "transaksi" | "Open Bill" {
  return isOpenBillItem(item) ? "Open Bill" : "transaksi";
}

function itemTitle(item: SyncQueueItem): string {
  if (item.type === "open_bill_upsert") {
    const name = item.payload?.customerName;
    const displayName = typeof name === "string" && name.trim() !== "" ? name.trim() : "tanpa nama";
    return `Open Bill ${displayName}`;
  }
  if (item.type === "open_bill_delete") {
    return "Hapus Open Bill";
  }
  return payloadNumber(item);
}

function itemSubtitle(item: SyncQueueItem): string {
  if (item.type === "open_bill_upsert") return "Simpan perubahan Open Bill";
  if (item.type === "open_bill_delete") return "Hapus Open Bill";
  return payloadNumber(item);
}

export default function SyncFailedDialog({ onClose }: SyncFailedDialogProps) {
  const { failedItems } = useSyncQueue();
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<SyncQueueItem | null>(null);

  const hasOpenBillFailed = failedItems.some(isOpenBillItem);
  const hasTransactionFailed = failedItems.some((item) => item.type === "transaction");
  const failedLabel =
    hasOpenBillFailed && hasTransactionFailed
      ? "Transaksi & Open Bill"
      : hasOpenBillFailed
        ? "Open Bill"
        : "Transaksi";

  useEffect(() => {
    window.setTimeout(() => closeRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const handleRetry = (id: string) => {
    updateSyncItem(id, { status: "pending", lastError: undefined, failedAt: undefined });
    triggerSync();
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    removeSyncItem(deleteTarget.id);
    setDeleteTarget(null);
  };

  const deleteMessage = deleteTarget
    ? isOpenBillItem(deleteTarget)
      ? `${itemTitle(deleteTarget)} akan dihapus dari antrean dan tidak dikirim ke cloud. Perubahan Open Bill di perangkat ini tidak lagi disinkronkan.`
      : `Transaksi ${payloadNumber(deleteTarget)} akan dihapus dari antrean dan tidak dikirim ke cloud. Stok yang sudah terpotong di perangkat tidak dikembalikan.`
    : "";

  return (
    <>
      <div
        className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sync-failed-title"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
        >
          <div className="flex items-start justify-between gap-3 border-b border-line p-5">
            <div className="min-w-0">
              <h2 id="sync-failed-title" className="text-[18px] font-bold leading-tight text-foreground">
                {failedLabel} gagal terkirim
              </h2>
              <p className="mt-1 text-[13px] leading-snug text-muted">
                {failedItems.length > 0
                  ? `${failedItems.length} ${failedLabel} ditolak server dan belum masuk ke cloud.`
                  : "Tidak ada transaksi atau Open Bill yang gagal saat ini."}
              </p>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
              aria-label="Tutup daftar data gagal"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {failedItems.length === 0 ? (
              <p className="text-[14px] leading-relaxed text-muted">
                Semua transaksi dan Open Bill di antrean sedang diproses atau sudah terkirim. Tutup
                dialog ini untuk melihat status terbaru di bilah atas.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {failedItems.map((item) => (
                  <li key={item.id} className="rounded-[8px] border border-line p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">
                          {isOpenBillItem(item) ? "Open Bill" : "Transaksi"}
                        </p>
                        <p className="text-[14px] font-semibold text-foreground">
                          {itemTitle(item)}
                        </p>
                        {item.type === "open_bill_upsert" && (
                          <p className="mt-0.5 text-[13px] text-muted">{itemSubtitle(item)}</p>
                        )}
                      </div>
                      {item.type === "open_bill_delete" ? (
                        <span className="text-[13px] text-muted">Tanpa nominal</span>
                      ) : (
                        <p className="tabular text-[14px] font-semibold text-foreground">
                          {formatRupiah(payloadTotal(item))}
                        </p>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-muted">
                      {formatDateTime(item.failedAt ?? item.createdAt)}
                    </p>
                    <p className="mt-2 flex items-start gap-1.5 text-[13px] leading-relaxed text-danger">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{translateSyncError(item.lastError, itemErrorSubject(item))}</span>
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRetry(item.id)}
                        className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
                      >
                        <RotateCcw className="size-4" aria-hidden />
                        Kirim ulang
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-danger px-3.5 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft"
                      >
                        <Trash2 className="size-4" aria-hidden />
                        Hapus dari antrean
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {deleteTarget && (
        <ConfirmDialog
          title="Hapus dari antrean?"
          message={deleteMessage}
          confirmLabel="Hapus dari antrean"
          onConfirm={handleConfirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, RotateCcw, Trash2, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { formatDateTime, formatNumber, formatRupiah } from "../../lib/format";
import {
  syncDataTypeLabel,
  syncFailureLabels,
  syncSubjectForItemType,
  translateSyncError,
  type SyncErrorSubject,
} from "../../lib/sync-errors";
import {
  computeQueueHolds,
  failedModifierGroupIndex,
  hasNewerModifierGroupUpsert,
  modifierGroupIdOf,
  removeSyncItem,
  updateSyncItem,
  type QueueHold,
  type SyncQueueItem,
} from "../../lib/sync-queue";
import { triggerSync } from "../../lib/sync-engine";
import ConfirmDialog from "../ui/ConfirmDialog";
import { lockBodyScroll } from "../../lib/scroll-lock";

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

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function hasAmount(item: SyncQueueItem): boolean {
  return item.type === "transaction" || item.type === "open_bill_upsert";
}

function itemErrorSubject(item: SyncQueueItem): SyncErrorSubject {
  return syncSubjectForItemType(item.type);
}

function catalogItemName(item: SyncQueueItem): string {
  const payload = asRecord(item.payload);
  switch (item.type) {
    case "category_upsert":
      return asString(asRecord(payload.category ?? payload).name) || "Kategori";
    case "unit_upsert":
      return asString(asRecord(payload.unit ?? payload).name) || "Satuan";
    case "supplier_upsert":
      return asString(asRecord(payload.supplier ?? payload).name) || "Supplier";
    case "product_upsert":
      return asString(asRecord(payload.product ?? payload).name) || "Produk";
    case "stock_movement":
      return asString(payload.productName) || "Pergerakan stok";
    case "modifier_group_upsert":
      return asString(asRecord(payload.group ?? payload).name) || "Grup topping";
    default:
      return asString(payload.name) || asString(payload.abbreviation) || syncDataTypeLabel(item.type);
  }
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
  if (item.type === "transaction") {
    return payloadNumber(item);
  }
  if (item.type === "product_delete") {
    return `Hapus produk ${catalogItemName(item)}`;
  }
  if (item.type === "unit_delete") {
    return `Hapus satuan ${catalogItemName(item)}`;
  }
  if (item.type === "category_delete") {
    return `Hapus kategori ${catalogItemName(item)}`;
  }
  if (item.type === "supplier_delete") {
    return `Hapus supplier ${catalogItemName(item)}`;
  }
  if (item.type === "modifier_group_delete") {
    return `Hapus grup topping ${catalogItemName(item)}`;
  }
  return catalogItemName(item);
}

function itemSubtitle(item: SyncQueueItem): string {
  const payload = asRecord(item.payload);
  switch (item.type) {
    case "open_bill_upsert":
      return "Simpan perubahan Open Bill";
    case "open_bill_delete":
      return "Hapus Open Bill";
    case "product_upsert":
      return "Simpan data produk";
    case "product_delete":
      return "Hapus produk";
    case "category_upsert":
      return "Simpan data kategori";
    case "category_delete":
      return "Hapus kategori";
    case "unit_upsert":
      return "Simpan data satuan";
    case "unit_delete":
      return "Hapus satuan";
    case "supplier_upsert":
      return "Simpan data supplier";
    case "supplier_delete":
      return "Hapus supplier";
    case "modifier_group_upsert":
      return "Simpan grup topping";
    case "modifier_group_delete":
      return "Hapus grup topping";
    case "stock_movement": {
      const quantity = Number(payload.quantity) || 0;
      const kind =
        asString(payload.type) === "restock"
          ? "Stok masuk"
          : quantity < 0
            ? "Stok keluar"
            : "Koreksi stok";
      return `${kind} ${formatNumber(Math.abs(quantity), 3)}`;
    }
    default:
      return payloadNumber(item);
  }
}

export default function SyncFailedDialog({ onClose }: SyncFailedDialogProps) {
  const { failedItems, pendingItems, items } = useSyncQueue();
  // Transaksi/Open Bill yang ditahan karena memakai grup topping yang gagal disimpan
  // (termasuk item sesudahnya untuk Open Bill yang sama, FIFO).
  const failedGroups = failedModifierGroupIndex(items);
  const holds = computeQueueHolds(pendingItems, failedGroups);
  const heldItems = pendingItems
    .map((item) => ({ item, hold: holds.get(item.id) }))
    .filter((entry): entry is { item: SyncQueueItem; hold: QueueHold } => entry.hold !== undefined);
  const heldCountForGroup = (item: SyncQueueItem): number => {
    if (item.type !== "modifier_group_upsert") return 0;
    const groupId = modifierGroupIdOf(item);
    if (!groupId) return 0;
    return heldItems.filter(({ hold }) => hold.failure?.groupId === groupId).length;
  };
  const hasNewerGroupVersion = (item: SyncQueueItem): boolean =>
    hasNewerModifierGroupUpsert(items, item);
  const groupHasNewerVersion = (groupId: string): boolean =>
    items.some(
      (item) =>
        item.type === "modifier_group_upsert" &&
        item.status === "failed" &&
        modifierGroupIdOf(item) === groupId &&
        hasNewerModifierGroupUpsert(items, item),
    );
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<SyncQueueItem | null>(null);

  const failedTypes = syncFailureLabels(failedItems);
  const failedLabel = failedTypes.join(" & ") || "Data";

  useEffect(() => {
    window.setTimeout(() => closeRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    const releaseScrollLock = lockBodyScroll();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      releaseScrollLock();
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
    triggerSync();
  };

  const deleteHeldCount = deleteTarget ? heldCountForGroup(deleteTarget) : 0;
  const deleteMessage = deleteTarget
    ? deleteTarget.type === "modifier_group_upsert" && deleteHeldCount > 0
      ? `${itemTitle(deleteTarget)} akan dihapus dari antrean dan tidak dikirim ke cloud. ${formatNumber(deleteHeldCount)} transaksi/Open Bill memakai grup ini dan akan ditolak server bila grup tidak disimpan. Penjualan itu tidak akan masuk cloud.`
      : deleteTarget.type === "open_bill_upsert" || deleteTarget.type === "open_bill_delete"
        ? `${itemTitle(deleteTarget)} akan dihapus dari antrean dan tidak dikirim ke cloud. Perubahan Open Bill di perangkat ini tidak lagi disinkronkan.`
        : deleteTarget.type === "transaction"
          ? `Transaksi ${payloadNumber(deleteTarget)} akan dihapus dari antrean dan tidak dikirim ke cloud. Stok yang sudah terpotong di perangkat tidak dikembalikan.`
          : deleteTarget.type === "stock_movement"
            ? `${itemTitle(deleteTarget)} akan dihapus dari antrean dan tidak dikirim ke cloud. Perubahan stok di perangkat ini tidak dikembalikan otomatis.`
            : `${itemTitle(deleteTarget)} akan dihapus dari antrean dan tidak dikirim ke cloud. Perubahan ${syncDataTypeLabel(deleteTarget.type).toLowerCase()} di perangkat ini tidak lagi disinkronkan.`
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
                  ? `${failedItems.length} data (${failedLabel}) ditolak server dan belum masuk ke cloud.`
                  : "Tidak ada data perubahan yang gagal saat ini."}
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
                Semua perubahan di antrean sedang diproses atau sudah terkirim. Tutup dialog ini
                untuk melihat status terbaru di bilah atas.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {failedItems.map((item) => (
                  <li key={item.id} className="rounded-[8px] border border-line p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">
                          {syncDataTypeLabel(item.type)}
                        </p>
                        <p className="text-[14px] font-semibold text-foreground">
                          {itemTitle(item)}
                        </p>
                        {item.type !== "transaction" && (
                          <p className="mt-0.5 text-[13px] text-muted">{itemSubtitle(item)}</p>
                        )}
                      </div>
                      {hasAmount(item) ? (
                        <p className="tabular text-[14px] font-semibold text-foreground">
                          {formatRupiah(payloadTotal(item))}
                        </p>
                      ) : (
                        <span className="text-[13px] text-muted">Tanpa nominal</span>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-muted">
                      {formatDateTime(item.failedAt ?? item.createdAt)}
                    </p>
                    <p className="mt-2 flex items-start gap-1.5 text-[13px] leading-relaxed text-danger">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{translateSyncError(item.lastError, itemErrorSubject(item))}</span>
                    </p>
                    {heldCountForGroup(item) > 0 && (
                      <p className="mt-1 text-[13px] font-semibold leading-relaxed text-warning">
                        {formatNumber(heldCountForGroup(item))} transaksi/Open Bill memakai grup ini dan ditahan
                        sampai {hasNewerGroupVersion(item) ? "versi barunya" : "grup"} berhasil disimpan atau
                        dihapus dari antrean.
                      </p>
                    )}
                    {hasNewerGroupVersion(item) && (
                      <p className="mt-1 text-[13px] leading-relaxed text-muted">
                        Ada versi grup yang lebih baru di antrean dan akan dikirim otomatis. Versi lama ini
                        tidak perlu dikirim ulang.
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {!hasNewerGroupVersion(item) && (
                        <button
                          type="button"
                          onClick={() => handleRetry(item.id)}
                          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
                        >
                          <RotateCcw className="size-4" aria-hidden />
                          Kirim ulang
                        </button>
                      )}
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

            {heldItems.length > 0 && (
              <section className="mt-5" aria-labelledby="sync-held-title">
                <h3 id="sync-held-title" className="text-[14px] font-bold text-foreground">
                  Ditahan, belum dikirim ({formatNumber(heldItems.length)})
                </h3>
                <ul className="mt-2 flex flex-col gap-2">
                  {heldItems.map(({ item, hold }) => (
                    <li key={item.id} className="rounded-[8px] border border-warning/55 bg-warning-soft p-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="text-[14px] font-semibold text-foreground">{itemTitle(item)}</p>
                        {hasAmount(item) && (
                          <p className="tabular text-[14px] font-semibold text-foreground">
                            {formatRupiah(payloadTotal(item))}
                          </p>
                        )}
                      </div>
                      {hold.kind === "bill" ? (
                        <p className="mt-1 text-[13px] leading-relaxed text-warning">
                          Menunggu Open Bill {hold.billLabel} terkirim lebih dulu.
                        </p>
                      ) : (
                        <p className="mt-1 text-[13px] leading-relaxed text-warning">
                          Transaksi/Open Bill ini memakai grup topping {hold.failure.groupName} yang gagal disimpan
                          {hold.failure.reason
                            ? `: ${translateSyncError(hold.failure.reason, "grup pilihan")}`
                            : "."}{" "}
                          {groupHasNewerVersion(hold.failure.groupId)
                            ? "Ada versi grup yang lebih baru di antrean dan akan dikirim otomatis; atau hapus grup itu dari antrean. Setelahnya transaksi/Open Bill terkirim otomatis."
                            : "Kirim ulang atau hapus grup itu dari antrean; setelahnya transaksi/Open Bill terkirim otomatis."}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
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

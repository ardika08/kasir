import type { TransactionSyncState } from "../../lib/transactions-api";

const styles: Record<
  Exclude<TransactionSyncState, "synced">,
  { label: string; className: string; dot: string }
> = {
  pending: {
    label: "Belum terkirim",
    className: "bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  failed: {
    label: "Gagal terkirim",
    className: "bg-danger-soft text-danger",
    dot: "bg-danger",
  },
};

type SyncStatusBadgeProps = {
  state: TransactionSyncState;
};

/** Penanda status sinkron transaksi antrean lokal; null bila sudah tersinkron. */
export default function SyncStatusBadge({ state }: SyncStatusBadgeProps) {
  if (state === "synced") return null;

  const style = styles[state];

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold",
        style.className,
      ].join(" ")}
    >
      <span className={["size-1.5 rounded-full", style.dot].join(" ")} />
      {style.label}
    </span>
  );
}

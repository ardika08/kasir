import type { TransactionStatus } from "../../lib/transactions-api";

const styles: Record<TransactionStatus, { label: string; className: string; dot: string }> = {
  completed: {
    label: "Selesai",
    className: "bg-success-soft text-success",
    dot: "bg-success",
  },
  open: {
    label: "Open Bill",
    className: "bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  voided: {
    label: "Dibatalkan",
    className: "bg-danger-soft text-danger",
    dot: "bg-danger",
  },
};

type StatusBadgeProps = {
  status: TransactionStatus;
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  const style = styles[status];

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

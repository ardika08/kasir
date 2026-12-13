import { CheckCircle2, XCircle } from "lucide-react";
import type { CatalogOrderStatus } from "../../data/catalog-orders";

const statusStyles: Record<
  CatalogOrderStatus,
  { label: string; className: string; icon: typeof CheckCircle2 | null }
> = {
  new: {
    label: "Baru",
    className: "bg-warning-soft text-warning",
    icon: null,
  },
  completed: {
    label: "Selesai",
    className: "bg-success-soft text-success",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Dibatalkan",
    className: "bg-danger-soft text-danger",
    icon: XCircle,
  },
};

export default function OrderStatusBadge({ status }: { status: CatalogOrderStatus }) {
  const badge = statusStyles[status];
  const Icon = badge.icon;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold ${badge.className}`}
    >
      {Icon && <Icon className="size-3" />}
      {badge.label}
    </span>
  );
}

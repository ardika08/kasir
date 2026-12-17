import { CheckCircle2, XCircle } from "lucide-react";
import type { CatalogOrderStatus } from "../../data/catalog-orders";

const statusStyles: Record<
  CatalogOrderStatus,
  { label: string; className: string; icon: typeof CheckCircle2 | null }
> = {
  new: {
    label: "Baru",
    className: "text-warning",
    icon: null,
  },
  completed: {
    label: "Selesai",
    className: "text-success",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Dibatalkan",
    className: "text-danger",
    icon: XCircle,
  },
};

export default function OrderStatusBadge({ status }: { status: CatalogOrderStatus }) {
  const badge = statusStyles[status];
  const Icon = badge.icon;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold ${badge.className}`}
    >
      {Icon && <Icon className="size-4" aria-hidden />}
      {badge.label}
    </span>
  );
}

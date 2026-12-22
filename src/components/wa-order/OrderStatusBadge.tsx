import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import type { OrderStatus } from "../../lib/public-catalog-api";

const statusStyles: Record<
  OrderStatus,
  { label: string; className: string; icon: typeof CheckCircle2 | null }
> = {
  new: {
    label: "Baru",
    className: "text-warning",
    icon: null,
  },
  processing: {
    label: "Diproses",
    className: "text-brand",
    icon: Clock3,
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

export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const badge = statusStyles[status] ?? statusStyles.new;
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

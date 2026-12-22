import { Banknote, CreditCard, Landmark, QrCode } from "lucide-react";
import type { PaymentMethod } from "../../lib/transactions-api";

export const paymentMethodOptions: Record<
  PaymentMethod,
  { label: string; icon: typeof Banknote }
> = {
  cash: { label: "Tunai", icon: Banknote },
  qris: { label: "QRIS", icon: QrCode },
  transfer: { label: "Transfer", icon: Landmark },
  card: { label: "Kartu", icon: CreditCard },
};

type PaymentMethodLabelProps = {
  method?: PaymentMethod | null;
  methods?: PaymentMethod[];
};

export default function PaymentMethodLabel({ method, methods }: PaymentMethodLabelProps) {
  const raw = methods && methods.length > 0 ? methods : method ? [method] : [];
  const list = raw.filter((entry, index) => raw.indexOf(entry) === index);

  if (list.length === 0) {
    return <span className="text-[13px] text-muted">Belum dibayar</span>;
  }

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-muted">
      <span className="inline-flex shrink-0 items-center gap-1">
        {list.map((entry) => {
          const Icon = paymentMethodOptions[entry].icon;
          return <Icon key={entry} className="size-3.5" strokeWidth={1.8} aria-hidden />;
        })}
      </span>
      <span className="truncate">
        {list.map((entry) => paymentMethodOptions[entry].label).join(" + ")}
      </span>
    </span>
  );
}

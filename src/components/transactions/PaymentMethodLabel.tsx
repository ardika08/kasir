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
};

export default function PaymentMethodLabel({ method }: PaymentMethodLabelProps) {
  if (!method) {
    return <span className="text-[13px] text-muted">Belum dibayar</span>;
  }

  const option = paymentMethodOptions[method];
  const Icon = option.icon;

  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted">
      <Icon className="size-3.5" strokeWidth={1.8} aria-hidden />
      {option.label}
    </span>
  );
}

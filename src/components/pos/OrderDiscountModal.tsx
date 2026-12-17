import { ReceiptText } from "lucide-react";
import type { LineDiscount } from "../../lib/cart";
import { formatNumber, formatRupiah } from "../../lib/format";
import DiscountDialog from "./DiscountDialog";

type OrderDiscountModalProps = {
  base: number;
  itemCount: number;
  initialDiscount: LineDiscount | null;
  onSave: (discount: LineDiscount | null) => void;
  onClose: () => void;
};

export default function OrderDiscountModal({
  base,
  itemCount,
  initialDiscount,
  onSave,
  onClose,
}: OrderDiscountModalProps) {
  return (
    <DiscountDialog
      title="Diskon Pesanan"
      subtitle="Potongan untuk total belanja."
      targetIcon={<ReceiptText className="size-5 text-brand" />}
      targetLabel="Total belanja setelah diskon item"
      targetMeta={`${formatNumber(itemCount)} barang · ${formatRupiah(base)}`}
      base={base}
      initialDiscount={initialDiscount}
      netLabel="Total setelah diskon"
      onSave={onSave}
      onClose={onClose}
    />
  );
}

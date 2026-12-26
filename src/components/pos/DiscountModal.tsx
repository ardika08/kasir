import { Package } from "lucide-react";
import { lineGross, lineUnitPrice, type CartLine, type LineDiscount } from "../../lib/cart";
import { modifiersInlineLabel } from "../../lib/modifiers";
import { formatNumber, formatRupiah } from "../../lib/format";
import DiscountDialog from "./DiscountDialog";

type DiscountModalProps = {
  line: CartLine;
  onSave: (discount: LineDiscount | null) => void;
  onClose: () => void;
};

export default function DiscountModal({ line, onSave, onClose }: DiscountModalProps) {
  const gross = lineGross(line);

  return (
    <DiscountDialog
      context="item"
      title="Diskon Barang"
      subtitle="Atur potongan untuk barang ini saja."
      targetIcon={<Package className="size-5 text-muted" />}
      targetLabel={line.modifiers?.length ? `${line.product.name} (${modifiersInlineLabel(line.modifiers)})` : line.product.name}
      targetMeta={`${formatNumber(line.qty, 2)} ${line.product.unit} × ${formatRupiah(lineUnitPrice(line))} = ${formatRupiah(gross)}`}
      base={gross}
      initialDiscount={line.discount}
      netLabel="Harga setelah diskon"
      onSave={onSave}
      onClose={onClose}
    />
  );
}

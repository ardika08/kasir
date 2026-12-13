import { lineGross, type CartLine, type LineDiscount } from "../../lib/cart";
import { formatRupiah } from "../../lib/format";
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
      title="Diskon Barang"
      subtitle="Atur potongan untuk item ini saja."
      targetIcon={<span aria-hidden>{line.product.emoji}</span>}
      targetLabel={line.product.name}
      targetMeta={`${line.qty} ${line.product.unit} × ${formatRupiah(line.product.price)} = ${formatRupiah(gross)}`}
      base={gross}
      initialDiscount={line.discount}
      netLabel="Harga setelah diskon"
      onSave={onSave}
      onClose={onClose}
    />
  );
}

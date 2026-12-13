import { Calculator } from "lucide-react";
import { formatNumber, formatRupiah } from "../../lib/format";

type OrderSummaryProps = {
  subtotal: number;
  itemCount: number;
  itemDiscount?: number;
  orderDiscount?: number;
};

export default function OrderSummary({
  subtotal,
  itemCount,
  itemDiscount = 0,
  orderDiscount = 0,
}: OrderSummaryProps) {
  const safeItemDiscount = Math.min(Math.max(itemDiscount, 0), subtotal);
  const safeOrderDiscount = Math.min(
    Math.max(orderDiscount, 0),
    subtotal - safeItemDiscount,
  );
  const total = subtotal - safeItemDiscount - safeOrderDiscount;

  return (
    <div>
      <dl className="space-y-1.5 text-[13px]">
        <div className="flex items-center justify-between gap-3 text-muted">
          <dt>
            Subtotal
            <span className="ml-1 text-[12px] text-muted/80">
              ({formatNumber(itemCount)} item)
            </span>
          </dt>
          <dd className="font-medium text-foreground tabular">{formatRupiah(subtotal)}</dd>
        </div>

        <div className="flex items-center justify-between gap-3 text-muted">
          <dt>Diskon item</dt>
          <dd className="font-medium tabular">
            {safeItemDiscount > 0 ? (
              <span className="text-success">−{formatRupiah(safeItemDiscount)}</span>
            ) : (
              <span className="text-muted">—</span>
            )}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3 text-muted">
          <dt>Diskon pesanan</dt>
          <dd className="font-medium tabular">
            {safeOrderDiscount > 0 ? (
              <span className="text-success">−{formatRupiah(safeOrderDiscount)}</span>
            ) : (
              <span className="text-muted">—</span>
            )}
          </dd>
        </div>

        <div className="mt-1 flex items-end justify-between gap-3 border-t border-dashed border-line pt-2.5">
          <dt className="text-[14px] font-semibold">Total</dt>
          <dd className="text-right">
            <span className="block text-[23px] font-semibold leading-none tracking-tight text-brand tabular">
              {formatRupiah(total)}
            </span>
            <span className="mt-1 flex items-center justify-end gap-1 text-[12px] font-medium text-muted">
              <Calculator className="size-3" />
              Dihitung otomatis
            </span>
          </dd>
        </div>
      </dl>
    </div>
  );
}

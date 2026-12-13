import {
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  ReceiptText,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  lineDiscountAmount,
  lineGross,
  lineNet,
  type CartLine,
} from "../../lib/cart";
import { formatNumber, formatRupiah } from "../../lib/format";
import OrderSummary from "./OrderSummary";

type CartPanelProps = {
  lines: CartLine[];
  subtotal: number;
  discountTotal: number;
  orderDiscountAmount: number;
  onClear: () => void;
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  onEditDiscount: (productId: string) => void;
  onEditOrderDiscount: () => void;
  onSaveBill: () => void;
  onPay: () => void;
};

export default function CartPanel({
  lines,
  subtotal,
  discountTotal,
  orderDiscountAmount,
  onClear,
  onIncrease,
  onDecrease,
  onRemove,
  onEditDiscount,
  onEditOrderDiscount,
  onSaveBill,
  onPay,
}: CartPanelProps) {
  const totalQty = lines.reduce((total, line) => total + line.qty, 0);
  const empty = lines.length === 0;

  return (
    <aside
      aria-label="Keranjang pesanan"
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface card-shadow xl:sticky xl:top-[84px] xl:h-[calc(100dvh-184px)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-soft text-brand">
            <ShoppingCart className="size-[17px]" />
          </span>
          <div>
            <h2 className="text-[14.5px] font-semibold leading-tight">Pesanan</h2>
            <p className="text-[12.5px] text-muted">
              {empty ? "Belum ada item" : `${formatNumber(totalQty)} item · ${lines.length} produk`}
            </p>
          </div>
        </div>

        {!empty && (
          <button
            type="button"
            onClick={onClear}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
            aria-label="Kosongkan keranjang"
            title="Kosongkan keranjang"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {empty ? (
          <div className="grid h-full min-h-56 place-items-center px-6 py-10 text-center">
            <div>
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-surface-muted text-muted">
                <ReceiptText className="size-7" />
              </span>
              <p className="mt-3 text-[14px] font-medium">Keranjang masih kosong</p>
              <p className="mx-auto mt-1 max-w-52 text-[12.5px] leading-relaxed text-muted">
                Pilih produk di sebelah kiri untuk mulai mencatat pesanan.
              </p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((line) => {
              const { product, qty, discount } = line;
              const atStockLimit = qty >= product.stock;
              const gross = lineGross(line);
              const itemDiscount = lineDiscountAmount(line);
              const net = lineNet(line);

              return (
                <li key={product.id} className="px-3.5 py-3">
                  <div className="flex items-start gap-2.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-muted text-xl">
                      {product.emoji}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-medium">{product.name}</p>
                          <p className="text-[12px] text-muted tabular">
                            {formatRupiah(product.price)} / {product.unit}
                          </p>
                          {itemDiscount > 0 && (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-success-soft px-1.5 py-0.5 text-[12px] font-semibold text-success">
                              <Tag className="size-2.5" />
                              {discount?.type === "percent"
                                ? `${discount.value}%`
                                : formatRupiah(itemDiscount)}{" "}
                              · −{formatRupiah(itemDiscount)}
                            </span>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="block text-[13.5px] font-semibold tabular">
                            {formatRupiah(net)}
                          </span>
                          {itemDiscount > 0 && (
                            <span className="block text-[12px] text-muted line-through tabular">
                              {formatRupiah(gross)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center overflow-hidden rounded-md border border-line bg-surface">
                          <button
                            type="button"
                            onClick={() => onDecrease(product.id)}
                            className="grid size-7 place-items-center text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            aria-label={`Kurangi jumlah ${product.name}`}
                            title="Kurangi"
                          >
                            <Minus className="size-3.5" strokeWidth={2.2} />
                          </button>
                          <span className="min-w-7 text-center text-[13px] font-semibold tabular">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onIncrease(product.id)}
                            disabled={atStockLimit}
                            className="grid size-7 place-items-center text-muted transition-colors hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
                            aria-label={`Tambah jumlah ${product.name}`}
                            title={atStockLimit ? "Stok tidak mencukupi" : "Tambah"}
                          >
                            <Plus className="size-3.5" strokeWidth={2.2} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          {atStockLimit && (
                            <span className="text-[12px] font-semibold text-warning">
                              Maks. stok
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditDiscount(product.id)}
                            className={[
                              "grid size-7 place-items-center rounded-lg transition-colors",
                              itemDiscount > 0
                                ? "text-success hover:bg-success-soft"
                                : "text-muted hover:bg-brand-soft hover:text-brand",
                            ].join(" ")}
                            aria-label={`Atur diskon ${product.name}`}
                            title={itemDiscount > 0 ? "Ubah diskon" : "Beri diskon"}
                          >
                            <Tag className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemove(product.id)}
                            className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            aria-label={`Hapus ${product.name} dari keranjang`}
                            title="Hapus barang"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-line bg-surface-muted/60 p-3.5">
          <button
            type="button"
            onClick={onEditOrderDiscount}
            disabled={empty}
            className="mb-2.5 flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-line bg-surface px-3 py-2 text-left transition-colors hover:border-brand/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
              <Tag className="size-3.5 text-brand" />
              Diskon pesanan
            </span>
            <span
              className={[
                "text-[12.5px] tabular",
                orderDiscountAmount > 0 ? "font-semibold text-success" : "font-medium text-muted",
              ].join(" ")}
            >
              {orderDiscountAmount > 0 ? `−${formatRupiah(orderDiscountAmount)}` : "Tambah"}
            </span>
          </button>

        <OrderSummary
          subtotal={subtotal}
          itemCount={totalQty}
          itemDiscount={discountTotal}
          orderDiscount={orderDiscountAmount}
        />

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onSaveBill}
            disabled={empty}
            className="h-10 rounded-lg border border-line bg-surface text-[13px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            Simpan Bill
          </button>
          <button
            type="button"
            onClick={onPay}
            disabled={empty}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-brand text-[13.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            Bayar
            <ArrowRight className="size-4" strokeWidth={2.2} />
          </button>
        </div>

        <p className="mt-2 flex items-center justify-between gap-2 text-[12px] text-muted">
          <span>Tunai · QRIS · Transfer · Kartu</span>
          <span className="inline-flex items-center gap-1 font-medium text-success">
            <CheckCircle2 className="size-3" />
            Tersimpan di perangkat
          </span>
        </p>
      </div>
    </aside>
  );
}

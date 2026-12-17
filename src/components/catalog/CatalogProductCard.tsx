import { Minus, Package, Plus } from "lucide-react";
import { getCategoryName, type InventoryProduct } from "../../data/inventory";
import { formatNumber, formatRupiah } from "../../lib/format";

type CatalogProductCardProps = {
  product: InventoryProduct;
  quantity: number;
  onAdd: (product: InventoryProduct) => void;
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
};

/**
 * Satu sel produk di katalog buku kas: foto (bila ada) atau petak Paket netral,
 * lalu nama, status stok, dan harga bertinta biru. Sel dibatasi garis rambut
 * oleh grid induknya, tanpa kartu, bayangan, atau gradien.
 */
export default function CatalogProductCard({
  product,
  quantity,
  onAdd,
  onIncrease,
  onDecrease,
}: CatalogProductCardProps) {
  const soldOut = product.stock <= 0;
  const lowStock = !soldOut && product.stock <= product.minStock;
  const atLimit = !soldOut && quantity >= product.stock;
  const inOrder = quantity > 0;

  const stockLabel = soldOut
    ? "stok habis"
    : lowStock
      ? `sisa ${formatNumber(product.stock)} ${product.unit}`
      : `stok ${formatNumber(product.stock)}`;

  return (
    <article className="flex min-h-40 flex-col bg-surface text-left transition-colors focus-within:outline-2 focus-within:outline-brand">
      <div className="grid h-32 shrink-0 place-items-center overflow-hidden bg-surface-muted">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={product.name} className="size-full object-cover" />
        ) : (
          <Package className="size-9 text-muted/70" aria-hidden />
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-1 px-3 py-2.5">
        <p className="text-[12px] text-muted">{getCategoryName(product.categoryId)}</p>
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{product.name}</h3>

        {(soldOut || lowStock || atLimit) && (
          <p
            className={[
              "text-[13px] font-semibold",
              soldOut ? "text-danger" : "text-warning",
            ].join(" ")}
          >
            {soldOut ? "Stok habis" : atLimit ? "Maks. stok" : stockLabel}
          </p>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <p
            className={[
              "text-[16px] font-bold tabular",
              soldOut ? "text-muted" : "text-brand",
            ].join(" ")}
          >
            {formatRupiah(product.price)}
          </p>
          <span className="text-[12px] text-muted">/ {product.unit}</span>
        </div>

        <div className="pt-1.5">
          {inOrder ? (
            <div className="inline-flex w-full items-center rounded-[6px] border border-line">
              <button
                type="button"
                onClick={() => onDecrease(product.id)}
                className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                aria-label={`Kurangi jumlah ${product.name}`}
              >
                <Minus className="size-[18px]" strokeWidth={2.4} />
              </button>
              <span className="min-w-10 flex-1 text-center text-[15px] font-bold tabular">
                {formatNumber(quantity)}
              </span>
              <button
                type="button"
                onClick={() => onIncrease(product.id)}
                disabled={soldOut || atLimit}
                className="grid size-11 shrink-0 place-items-center rounded-[6px] text-brand transition-colors hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                aria-label={`Tambah jumlah ${product.name}`}
                title={atLimit ? "Stok tidak mencukupi" : "Tambah"}
              >
                <Plus className="size-[18px]" strokeWidth={2.4} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAdd(product)}
              disabled={soldOut || atLimit}
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-line text-[14px] font-semibold text-brand transition-colors hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-brand"
            >
              <Plus className="size-4" strokeWidth={2.5} />
              Tambah
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

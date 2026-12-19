import type { Product } from "../../data/mock";
import { formatNumber, formatRupiah } from "../../lib/format";

type ProductCardProps = {
  product: Product;
  quantity: number;
  onAdd: (product: Product) => void;
};

/** Ambang "stok menipis" di layar kasir (sama dengan peringatan halaman Produk). */
export const LOW_STOCK_THRESHOLD = 5;

/**
 * Satu sel produk di buku kas: nama, kode, harga bertinta biru. Sel dibatasi
 * garis rambut oleh grid induknya, tanpa kartu atau bayangan.
 */
export default function ProductCard({ product, quantity, onAdd }: ProductCardProps) {
  const soldOut = product.stock <= 0;
  const lowStock = !soldOut && product.stock <= LOW_STOCK_THRESHOLD;
  const atLimit = !soldOut && quantity >= product.stock;
  const inOrder = quantity > 0;

  const stockLabel = soldOut
    ? "stok habis"
    : lowStock
      ? `sisa ${formatNumber(product.stock, 2)} ${product.unit}`
      : `stok ${formatNumber(product.stock, 2)}`;

  return (
    <button
      type="button"
      // Tetap fokus-able & bisa diketuk: halaman menjelaskan kenapa tidak bertambah
      // (stok habis / maks. stok), bukan diam saja.
      onClick={() => onAdd(product)}
      aria-disabled={soldOut || atLimit}
      aria-label={`${product.name}, ${formatRupiah(product.price)}, ${stockLabel}${
        inOrder ? `, ${formatNumber(quantity, 2)} di pesanan` : ""
      }`}
      className={[
        "relative flex min-h-24 flex-col justify-between gap-2 px-3 py-2.5 text-left transition-colors",
        "focus-visible:z-10 focus-visible:outline-offset-[-2px]",
        soldOut
          ? "cursor-not-allowed bg-surface"
          : atLimit
            ? "cursor-not-allowed bg-brand-soft"
            : inOrder
              ? "bg-brand-soft hover:bg-brand-soft/70 active:bg-brand-soft/50"
              : "bg-surface hover:bg-surface-muted active:bg-brand-soft",
      ].join(" ")}
    >
      <span className="flex items-start justify-between gap-2">
        <span
          className={[
            "line-clamp-2 text-[15px] font-semibold leading-snug",
            soldOut ? "text-muted" : "text-foreground",
          ].join(" ")}
        >
          {product.name}
        </span>
        {inOrder && (
          <span
            aria-hidden
            className="grid h-6 min-w-6 shrink-0 place-items-center rounded-[6px] bg-brand px-1.5 text-[13px] font-bold text-on-brand tabular"
          >
            {formatNumber(quantity, 2)}
          </span>
        )}
      </span>

      {(soldOut || lowStock || atLimit) && (
        <span
          className={[
            "-mb-1 block text-[13px] font-semibold",
            soldOut ? "text-danger" : "text-warning",
          ].join(" ")}
        >
          {soldOut ? "Stok habis" : atLimit ? "Maks. stok" : stockLabel}
        </span>
      )}

      {/* Kode & harga sebaris bila muat; di sel sempit harga turun ke baris sendiri. */}
      <span className="flex flex-wrap items-end justify-between gap-x-2">
        <span className="whitespace-nowrap text-[13px] text-muted">{product.sku}</span>
        <span
          className={[
            "ml-auto shrink-0 text-[16px] font-bold tabular",
            soldOut ? "text-muted" : "text-brand",
          ].join(" ")}
        >
          {formatRupiah(product.price)}
        </span>
      </span>
    </button>
  );
}

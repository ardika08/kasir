import { memo } from "react";
import type { Product } from "../../data/mock";
import { productStockStatus } from "../../data/inventory";
import { allowsDecimalQty } from "../../lib/cart";
import { formatNumber, formatRupiah } from "../../lib/format";

type ProductCardProps = {
  product: Product;
  quantity: number;
  /** Produk punya grup pilihan (topping): ketuk membuka panel Pilih Topping. */
  hasModifiers?: boolean;
  onAdd: (product: Product, amount?: number, anchor?: HTMLElement | null) => void;
};

/**
 * Satu sel produk di buku kas: nama, kode, harga bertinta biru. Sel dibatasi
 * garis rambut oleh grid induknya, tanpa kartu atau bayangan.
 */
function ProductCard({ product, quantity, hasModifiers = false, onAdd }: ProductCardProps) {
  const soldOut = product.stock <= 0;
  const lowStock = productStockStatus(product) === "low";
  const decimalUnit = allowsDecimalQty(product.unit);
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
      onClick={(event) => onAdd(product, 1, event.currentTarget)}
      aria-disabled={soldOut || atLimit}
      aria-haspopup={hasModifiers && !soldOut && !atLimit ? "dialog" : undefined}
      aria-label={`${product.name}, ${formatRupiah(product.price)}${decimalUnit ? ` per ${product.unit}` : ""}, ${stockLabel}${
        hasModifiers ? ", ada pilihan topping" : ""
      }${inOrder ? `, ${formatNumber(quantity, 2)} di pesanan` : ""}`}
      className={[
        "relative flex min-h-24 flex-col justify-between gap-2 px-3 py-2.5 text-left transition-colors",
        // Fokus keyboard harus menonjol di atas garis rambut (juga di zoom 90% &
        // mode gelap): outline 3px ke dalam + basuhan biru. Chrome membulatkan lebar
        // outline ke piksel perangkat (3px → 2 piksel di zoom 90%), jadi cincin
        // inset 3px ikut menjamin tebalnya; outline tetap ada untuk forced-colors.
        // Klik mouse tidak berubah (hanya :focus-visible).
        "focus-visible:z-10 focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-brand focus-visible:bg-brand-soft focus-visible:shadow-[inset_0_0_0_3px_var(--brand)]",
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

      {/* Kode & harga sebaris bila muat; di sel sempit harga turun ke baris sendiri. */}
      <span className="flex flex-wrap items-end justify-between gap-x-2">
        <span className={`whitespace-nowrap text-[13px] ${soldOut ? "font-semibold text-danger" : atLimit || lowStock ? "font-semibold text-warning" : "text-muted"}`}>
          {soldOut
            ? "Stok habis"
            : atLimit
              ? "Maks. stok"
              : lowStock
                ? stockLabel
                : hasModifiers
                  ? "Ada pilihan"
                  : product.sku}
        </span>
        <span
          className={[
            "ml-auto shrink-0 text-[16px] font-bold tabular",
            soldOut ? "text-muted" : "text-brand",
          ].join(" ")}
        >
          {formatRupiah(product.price)}
          {decimalUnit && <span className="text-[13px] font-normal text-muted">/{product.unit}</span>}
        </span>
      </span>
    </button>
  );
}

/** Memo: kartu hanya dirender ulang bila produk, qty, status topping, atau onAdd berubah. */
export default memo(ProductCard);

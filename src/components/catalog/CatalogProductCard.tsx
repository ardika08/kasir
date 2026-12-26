import { Minus, Plus } from "lucide-react";
import ProductPhoto from "../products/ProductPhoto";
import { formatNumber, formatRupiah } from "../../lib/format";
import {
  catalogProductUnit,
  type PublicCatalogProduct,
} from "../../lib/public-catalog-api";

type CatalogProductCardProps = {
  product: PublicCatalogProduct;
  quantity: number;
  onAdd: (product: PublicCatalogProduct) => void;
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
  /** Produk punya pilihan (topping): tombol membuka pemilih, bukan stepper. */
  hasModifiers?: boolean;
  onChoose?: (product: PublicCatalogProduct) => void;
};

/**
 * Satu sel produk di katalog buku kas: bingkai foto berukuran tetap (fallback
 * ikon tanpa emoji bila kosong/gagal), lalu nama, status ketersediaan, dan
 * harga bertinta biru. Sel dibatasi garis rambut oleh grid induknya, tanpa
 * kartu, bayangan, atau gradien.
 */
export default function CatalogProductCard({
  product,
  quantity,
  onAdd,
  onIncrease,
  onDecrease,
  hasModifiers = false,
  onChoose,
}: CatalogProductCardProps) {
  const unit = catalogProductUnit(product);
  const soldOut = !product.available;
  const inOrder = quantity > 0;

  return (
    <article className="flex flex-col bg-surface text-left transition-colors focus-within:outline-2 focus-within:outline-brand">
      <ProductPhoto
        src={product.image_url}
        alt={`Foto ${product.name}`}
        className="aspect-[4/3] w-full shrink-0 border-b border-line"
        imageClassName="object-cover"
        loading="lazy"
      />

      <div className="flex min-h-0 flex-1 flex-col gap-1 px-3 py-2.5">
        {product.is_featured && (
          <p className="text-[12px] font-semibold text-brand">Pilihan toko</p>
        )}
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{product.name}</h3>
        {product.description && (
          <p className="line-clamp-2 text-[12px] leading-snug text-muted">
            {product.description}
          </p>
        )}

        <p
          className={[
            "text-[13px] font-semibold",
            soldOut ? "text-danger" : "text-success",
          ].join(" ")}
        >
          {soldOut ? "Habis" : "Tersedia"}
        </p>

        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <p
            className={[
              "text-[16px] font-bold tabular",
              soldOut ? "text-muted" : "text-brand",
            ].join(" ")}
          >
            {formatRupiah(product.price)}
          </p>
          <span className="text-[12px] text-muted">/ {unit}</span>
        </div>

        <div className="pt-1.5">
          {hasModifiers && onChoose ? (
            <>
              {inOrder && (
                <p className="pb-1 text-[13px] font-semibold text-brand tabular">
                  {formatNumber(quantity, 2)} di keranjang
                </p>
              )}
              <button
                type="button"
                onClick={() => onChoose(product)}
                disabled={soldOut}
                aria-haspopup="dialog"
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-line text-[14px] font-semibold text-brand transition-colors hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-brand"
              >
                <Plus className="size-4" strokeWidth={2.5} />
                {inOrder ? "Tambah lagi" : "Pilih"}
              </button>
            </>
          ) : inOrder ? (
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
                {formatNumber(quantity, 2)}
              </span>
              <button
                type="button"
                onClick={() => onIncrease(product.id)}
                disabled={soldOut}
                className="grid size-11 shrink-0 place-items-center rounded-[6px] text-brand transition-colors hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                aria-label={`Tambah jumlah ${product.name}`}
                title={soldOut ? "Habis" : "Tambah"}
              >
                <Plus className="size-[18px]" strokeWidth={2.4} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAdd(product)}
              disabled={soldOut}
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

import { Plus } from "lucide-react";
import type { Product } from "../../data/mock";
import { formatNumber, formatRupiah } from "../../lib/format";

type ProductCardProps = {
  product: Product;
  quantity: number;
  onAdd: (product: Product) => void;
};

export default function ProductCard({ product, quantity, onAdd }: ProductCardProps) {
  const soldOut = product.stock <= 0;

  return (
    <button
      type="button"
      onClick={() => onAdd(product)}
      disabled={soldOut}
      className={[
        "group relative flex flex-col rounded-xl border border-line bg-surface p-2 text-left transition-all",
        soldOut
          ? "cursor-not-allowed opacity-55"
          : "hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-[0_4px_12px_rgba(16,24,40,0.06)]",
        quantity > 0 && !soldOut ? "border-brand/50 ring-2 ring-brand/10" : "",
      ].join(" ")}
      aria-label={`Tambah ${product.name} ke keranjang`}
    >
      <div className="relative grid h-20 w-full place-items-center overflow-hidden rounded-lg bg-surface-muted sm:h-24">
        <span
          className="text-[34px] transition-transform duration-200 group-hover:scale-105"
          aria-hidden
        >
          {product.emoji}
        </span>

        {quantity > 0 && (
          <span className="absolute right-1.5 top-1.5 grid min-w-5 place-items-center rounded-full bg-brand px-1 py-0.5 text-[12px] font-semibold text-white">
            {quantity}
          </span>
        )}

        {soldOut && (
          <span className="absolute inset-x-1.5 bottom-1.5 rounded-md bg-danger px-1.5 py-0.5 text-center text-[12px] font-semibold text-white">
            Stok habis
          </span>
        )}

        {!soldOut && (
          <span className="absolute bottom-1.5 right-1.5 grid size-6 place-items-center rounded-md border border-line bg-surface/95 text-brand opacity-0 transition-opacity group-hover:opacity-100">
            <Plus className="size-3.5" strokeWidth={2.2} />
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-0.5 pb-0.5 pt-2">
        <span className="text-[12px] font-medium text-muted">
          {product.unit} · stok {formatNumber(product.stock)}
        </span>
        <span className="mt-0.5 line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground">
          {product.name}
        </span>
        <span className="mt-auto pt-1.5 text-[14px] font-semibold tabular text-foreground">
          {formatRupiah(product.price)}
        </span>
      </div>
    </button>
  );
}

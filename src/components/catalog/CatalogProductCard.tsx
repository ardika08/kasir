import { Plus } from "lucide-react";
import { getCategoryName, type InventoryProduct } from "../../data/inventory";
import { formatRupiah } from "../../lib/format";

type CatalogProductCardProps = {
  product: InventoryProduct;
  quantity: number;
  onAdd: (product: InventoryProduct) => void;
};

export default function CatalogProductCard({
  product,
  quantity,
  onAdd,
}: CatalogProductCardProps) {
  return (
    <article className="group relative overflow-hidden rounded-xl border border-line bg-surface transition-all hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
      <div className="relative grid h-32 place-items-center overflow-hidden bg-surface-muted">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            className="size-full object-cover"
          />
        ) : (
          <span
            className="text-[44px] transition-transform duration-200 group-hover:scale-105"
            aria-hidden
          >
            {product.emoji}
          </span>
        )}

        {quantity > 0 && (
          <span className="absolute left-2 top-2 grid min-w-5 place-items-center rounded-full bg-brand px-1 py-0.5 text-[10px] font-semibold text-white">
            {quantity}
          </span>
        )}

        <button
          type="button"
          onClick={() => onAdd(product)}
          className="absolute bottom-2 right-2 grid size-8 place-items-center rounded-lg bg-brand text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          aria-label={`Tambah ${product.name} ke pesanan`}
        >
          <Plus className="size-4" strokeWidth={2.5} />
        </button>
      </div>

      <div className="p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
          {getCategoryName(product.categoryId)}
        </p>
        <h3 className="mt-1 line-clamp-2 text-[13px] font-medium leading-snug">
          {product.name}
        </h3>
        <div className="mt-2 flex items-end justify-between gap-2">
          <p className="text-[14px] font-semibold tabular text-foreground">
            {formatRupiah(product.price)}
          </p>
          <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-muted">
            / {product.unit}
          </span>
        </div>
      </div>
    </article>
  );
}

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { categories, mockProducts, type Product } from "../../data/mock";
import ProductCard from "./ProductCard";
import ProductSearch from "./ProductSearch";

type ProductGridProps = {
  products: Product[];
  searchSuggestions: Product[];
  query: string;
  onQueryChange: (value: string) => void;
  activeCategory: string;
  onCategoryChange: (value: string) => void;
  getQuantity: (productId: string) => number;
  onAdd: (product: Product) => void;
};

export default function ProductGrid({
  products,
  searchSuggestions,
  query,
  onQueryChange,
  activeCategory,
  onCategoryChange,
  getQuantity,
  onAdd,
}: ProductGridProps) {
  const [inStockOnly, setInStockOnly] = useState(false);
  const displayedProducts = inStockOnly
    ? products.filter((product) => product.stock > 0)
    : products;

  return (
    <section
      aria-label="Pilih produk"
      className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-3.5 card-shadow md:p-4"
    >
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-[14.5px] font-semibold">Pilih Produk</h2>
          <p className="text-[12.5px] text-muted">{displayedProducts.length} produk tersedia</p>
        </div>
        <button
          type="button"
          onClick={() => setInStockOnly((current) => !current)}
          aria-pressed={inStockOnly}
          className={[
            "hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors sm:inline-flex",
            inStockOnly
              ? "border-brand/25 bg-brand-soft text-brand"
              : "border-line text-muted hover:bg-surface-muted hover:text-foreground",
          ].join(" ")}
        >
          <SlidersHorizontal className="size-3.5" />
          Stok tersedia
        </button>
      </div>

      <ProductSearch
        products={searchSuggestions}
        query={query}
        onQueryChange={onQueryChange}
        onAdd={onAdd}
        getQuantity={getQuantity}
      />

      <div className="scrollbar-thin -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {categories.map((category) => {
          const active = category.id === activeCategory;
          const count =
            category.id === "all"
              ? mockProducts.length
              : mockProducts.filter((product) => product.categoryId === category.id).length;

          return (
            <button
              key={category.id}
              type="button"
              onClick={() => onCategoryChange(category.id)}
              className={[
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors",
                active
                  ? "bg-brand font-semibold text-white shadow-sm shadow-brand/20"
                  : "border border-line bg-surface font-medium text-muted hover:border-brand/30 hover:text-foreground",
              ].join(" ")}
            >
              {category.name}
              <span
                className={[
                  "rounded px-1 py-px text-[12px] font-medium tabular",
                  active ? "bg-white/20 text-white" : "bg-surface-muted text-muted",
                ].join(" ")}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {displayedProducts.length === 0 ? (
        <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-line py-16 text-center">
          <div>
            <p className="text-[14px] font-semibold">Produk tidak ditemukan</p>
            <p className="mt-1 text-[13px] text-muted">
              Coba kata kunci lain, kategori berbeda, atau matikan filter stok.
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {displayedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              quantity={getQuantity(product.id)}
              onAdd={onAdd}
            />
          ))}
        </div>
      )}
    </section>
  );
}

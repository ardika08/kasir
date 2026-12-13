import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { CornerDownLeft, Search, SearchX, X } from "lucide-react";
import type { Product } from "../../data/mock";
import { formatNumber, formatRupiah } from "../../lib/format";
import { searchProducts } from "../../lib/search";
import HighlightedText from "./HighlightedText";

type ProductSearchProps = {
  products: Product[];
  query: string;
  onQueryChange: (value: string) => void;
  onAdd: (product: Product) => void;
  getQuantity: (productId: string) => number;
};

export default function ProductSearch({
  products,
  query,
  onQueryChange,
  onAdd,
  getQuantity,
}: ProductSearchProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const keyword = query.trim();
  const results = useMemo(() => searchProducts(products, keyword, 8), [products, keyword]);
  const showPanel = open && keyword.length > 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [keyword]);

  useEffect(() => {
    if (!showPanel) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [showPanel]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        if (query.trim().length > 0) setOpen(true);
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [query]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }

    if (!showPanel || results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % results.length);
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + results.length) % results.length);
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const product = results[activeIndex];
      if (product && product.stock > 0) onAdd(product);
    }
  };

  const handleChange = (value: string) => {
    onQueryChange(value);
    setOpen(value.trim().length > 0);
  };

  return (
    <div ref={wrapperRef} className="relative mt-3">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />

      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showPanel}
        aria-controls="product-search-results"
        aria-activedescendant={
          showPanel && results[activeIndex] ? `product-option-${results[activeIndex].id}` : undefined
        }
        value={query}
        onChange={(event) => handleChange(event.target.value)}
        onFocus={() => setOpen(query.trim().length > 0)}
        onKeyDown={handleKeyDown}
        placeholder="Cari nama, kode, atau barcode produk…"
        className="h-10 w-full rounded-lg border border-line bg-surface-muted pl-9 pr-20 text-[13.5px] outline-none transition-colors placeholder:text-muted focus:border-brand focus:bg-surface focus:ring-3 focus:ring-brand/15"
      />

      {query.length > 0 ? (
        <button
          type="button"
          onClick={() => {
            handleChange("");
            inputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          aria-label="Hapus pencarian"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-surface px-1.5 py-0.5 text-[12px] font-semibold text-muted sm:block">
          F2
        </kbd>
      )}

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-line bg-surface shadow-xl shadow-black/10 dark:shadow-black/40">
          {results.length === 0 ? (
            <div className="px-4 py-7 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-xl bg-surface-muted text-muted">
                <SearchX className="size-5" />
              </span>
              <p className="mt-2.5 text-[14px] font-semibold">Produk tidak ditemukan</p>
              <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-relaxed text-muted">
                Tidak ada produk yang cocok dengan{" "}
                <span className="font-semibold text-foreground">“{keyword}”</span>. Coba kata kunci
                lain, atau tambahkan produk baru lewat menu Produk.
              </p>
            </div>
          ) : (
            <>
              <ul
                id="product-search-results"
                role="listbox"
                aria-label="Hasil pencarian produk"
                className="scrollbar-thin max-h-[19rem] overflow-y-auto p-1.5"
              >
                {results.map((product, index) => {
                  const quantity = getQuantity(product.id);
                  const soldOut = product.stock <= 0;
                  const active = index === activeIndex;

                  return (
                    <li key={product.id} role="none">
                      <button
                        type="button"
                        id={`product-option-${product.id}`}
                        role="option"
                        aria-selected={active}
                        disabled={soldOut}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => {
                          if (!soldOut) onAdd(product);
                        }}
                        className={[
                          "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors",
                          active ? "bg-brand-soft" : "hover:bg-surface-muted",
                          soldOut ? "cursor-not-allowed opacity-55" : "cursor-pointer",
                        ].join(" ")}
                      >
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-muted text-lg">
                          {product.emoji}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium">
                            <HighlightedText text={product.name} keyword={keyword} />
                          </span>
                          <span className="mt-0.5 block truncate text-[12px] text-muted">
                            {product.sku} · {product.unit} · stok{" "}
                            {formatNumber(product.stock)}
                          </span>
                        </span>

                        <span className="shrink-0 text-right">
                          <span className="block text-[13px] font-semibold tabular">
                            {formatRupiah(product.price)}
                          </span>
                          {soldOut ? (
                            <span className="mt-0.5 block text-[12px] font-semibold text-danger">
                              Stok habis
                            </span>
                          ) : quantity > 0 ? (
                            <span className="mt-0.5 inline-block rounded-full bg-brand px-1.5 py-px text-[12px] font-semibold text-white">
                              {quantity} di pesanan
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="flex items-center justify-between gap-2 border-t border-line bg-surface-muted/70 px-3 py-1.5 text-[12px] text-muted">
                <span>
                  {results.length} hasil untuk “{keyword}”
                </span>
                <span className="hidden items-center gap-1 sm:flex">
                  <kbd className="rounded border border-line bg-surface px-1 font-semibold">↑</kbd>
                  <kbd className="rounded border border-line bg-surface px-1 font-semibold">↓</kbd>
                  pilih
                  <kbd className="ml-1 inline-flex items-center gap-0.5 rounded border border-line bg-surface px-1 font-semibold">
                    <CornerDownLeft className="size-2.5" />
                    tambah
                  </kbd>
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

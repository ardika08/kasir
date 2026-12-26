import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, PackageCheck, PackagePlus, PackageSearch } from "lucide-react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../../context/CurrentUserContext";
import type { CategoryOption } from "../../data/categories";
import type { Product } from "../../data/mock";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { canAccessPath } from "../../lib/role-access";
import ProductCard from "./ProductCard";
import ProductSearch from "./ProductSearch";

type ProductGridProps = {
  /** Semua produk (untuk hitungan per kategori). */
  allProducts: Product[];
  /** Produk setelah filter kategori + kata kunci. */
  products: Product[];
  searchSuggestions: Product[];
  query: string;
  onQueryChange: (value: string) => void;
  /** Kategori toko (urut). Kosong = tab kategori tidak ditampilkan. */
  categories: CategoryOption[];
  activeCategory: string;
  onCategoryChange: (value: string) => void;
  getQuantity: (productId: string) => number;
  onAdd: (product: Product, amount?: number, anchor?: HTMLElement | null) => boolean;
  /** Produk dengan grup pilihan aktif (membuka panel Pilih Topping). */
  hasModifiers?: (product: Product) => boolean;
  onScan: () => void;
  /** Dinaikkan dari luar (Esc / dialog tertutup) untuk mengembalikan fokus ke pencarian. */
  searchFocusSignal?: number;
  /** Membuka daftar pintasan keyboard (desktop/tablet). */
  onShortcutHelp?: () => void;
};

export default function ProductGrid({
  allProducts,
  products,
  searchSuggestions,
  query,
  onQueryChange,
  categories,
  activeCategory,
  onCategoryChange,
  getQuantity,
  onAdd,
  hasModifiers,
  onScan,
  searchFocusSignal,
  onShortcutHelp,
}: ProductGridProps) {
  const { role } = useCurrentUser();
  const canManageProducts = canAccessPath(role, "/produk");
  const canAddProducts = role === "owner" || role === "admin" || role === "warehouse";
  const hasNoProductsAtAll = allProducts.length === 0;
  const [inStockOnly, setInStockOnly] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  // F8: sakelar hanya tampil bila ada produk yang bisa dijual dengan stok 0.
  const showStockFilter = allProducts.some((product) => product.stock <= 0);
  // Tab kategori hanya untuk toko yang punya kategori dan produk; "Semua" selalu pertama.
  const hasCategoryTabs = categories.length > 0 && !hasNoProductsAtAll;
  const categoryTabs = hasCategoryTabs ? [{ id: "all", name: "Semua" }, ...categories] : [];
  const showFilterBar = !hasNoProductsAtAll && (hasCategoryTabs || showStockFilter);
  const stockFilterActive = showStockFilter && inStockOnly;
  const displayedProducts = stockFilterActive
    ? products.filter((product) => product.stock > 0)
    : products;
  // Dibacakan setelah ketikan berhenti, bukan di setiap huruf pencarian.
  const announcedCount = useDebouncedValue(`Menampilkan ${displayedProducts.length} produk`);

  const updateTabsOverflow = () => {
    const el = tabsRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  };

  useEffect(() => {
    updateTabsOverflow();
    const el = tabsRef.current;
    if (!el) return;
    const observer = new ResizeObserver(updateTabsOverflow);
    observer.observe(el);
    window.addEventListener("resize", updateTabsOverflow);
    void document.fonts.ready.then(updateTabsOverflow);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateTabsOverflow);
    };
  }, [hasCategoryTabs]);

  const scrollTabs = (direction: -1 | 1) => {
    const el = tabsRef.current;
    if (!el) return;
    el.scrollLeft += direction * Math.max(el.clientWidth - 44, 44);
    updateTabsOverflow();
  };

  // Tab yang dipilih lewat pintasan/klik tetap terlihat penuh di scroller.
  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    const activeTab = el.querySelector<HTMLElement>('button[aria-pressed="true"]');
    activeTab?.scrollIntoView({ inline: "nearest", block: "nearest" });
    updateTabsOverflow();
  }, [activeCategory, categories]);

  return (
    <section aria-label="Pilih produk" className="@container flex min-w-0 flex-col">
      <ProductSearch
        products={searchSuggestions}
        query={query}
        onQueryChange={onQueryChange}
        onAdd={onAdd}
        onScan={onScan}
        getQuantity={getQuantity}
        focusSignal={searchFocusSignal}
        onShortcutHelp={onShortcutHelp}
      />

      {/* Toko baru tanpa produk/kategori: tab kategori kosong hanya jadi gangguan. */}
      <div
        className={["mt-3 items-stretch border-b border-line", showFilterBar ? "flex" : "hidden"].join(" ")}
      >
        <div className="-mb-px flex min-w-0 flex-1 items-stretch">
          {hasCategoryTabs && canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollTabs(-1)}
              aria-label="Kategori sebelumnya"
              className="grid h-11 w-11 shrink-0 place-items-center border-r border-line bg-surface text-foreground focus-visible:outline-offset-[-2px]"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
          )}

          {hasCategoryTabs ? (
          <div
            ref={tabsRef}
            onScroll={updateTabsOverflow}
            className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="Kategori produk"
          >
            {categoryTabs.map((category) => {
              const active = category.id === activeCategory;
              const count =
                category.id === "all"
                  ? allProducts.length
                  : allProducts.filter((product) => product.categoryId === category.id).length;

              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={(event) => {
                    onCategoryChange(category.id);
                    event.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest" });
                  }}
                  onFocus={(event) => {
                    event.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest" });
                  }}
                  className={[
                    // Tablet landscape (lg–xl): sidebar menciut, jadi hemat lebar tab
                    // dengan padding lebih rapat dan menyembunyikan jumlah (muncul lagi ≥1280px).
                    "inline-flex h-11 shrink-0 items-center gap-1 border-b-[3px] px-1.5 text-[15px] transition-colors focus-visible:outline-offset-[-2px] sm:gap-1.5 sm:px-3 lg:px-1.5 xl:px-3",
                    active
                      ? "border-brand font-bold text-brand"
                      : "border-transparent font-medium text-muted hover:text-foreground",
                  ].join(" ")}
                >
                  {category.name}
                  {/* F22: jumlah per kategori disembunyikan di ponsel (<640px) dan tablet landscape (lg–xl) agar tab muat. */}
                  <span className="hidden text-[13px] font-medium text-muted tabular sm:inline lg:hidden xl:inline">{count}</span>
                </button>
              );
            })}
          </div>
          ) : (
            <div className="flex-1" aria-hidden />
          )}

          {hasCategoryTabs && canScrollRight && (
            <button
              type="button"
              onClick={() => scrollTabs(1)}
              aria-label="Kategori berikutnya"
              className="grid h-11 w-11 shrink-0 place-items-center border-l border-line bg-surface text-foreground focus-visible:outline-offset-[-2px]"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          )}
        </div>

        {showStockFilter && (
          // Area produk sempit (<600px, mis. tablet landscape 1024px dengan panel
          // Pesanan): sakelar menciut jadi ikon 44px agar tab kategori muat.
          // Di HP tetap kotak centang + "Stok" (tab di sana memang digulir).
          <button
            type="button"
            aria-pressed={stockFilterActive}
            aria-label="Hanya yang ada stok"
            title="Hanya yang ada stok"
            onClick={() => setInStockOnly((current) => !current)}
            className={[
              "-mb-px inline-flex h-11 min-w-11 shrink-0 items-center gap-1.5 border-b-[3px] border-l border-l-line justify-center px-2.5 md:w-auto md:min-w-0 md:justify-start md:px-3 md:@max-[600px]:w-11 md:@max-[600px]:justify-center md:@max-[600px]:px-0 text-[14px] font-semibold transition-colors",
              stockFilterActive
                ? "border-b-brand text-brand md:@max-[600px]:bg-brand-soft"
                : "border-b-transparent text-muted hover:text-foreground",
            ].join(" ")}
          >
            <span
              aria-hidden
              className={[
                "grid size-[18px] place-items-center rounded-[4px] border-[1.5px] md:@max-[600px]:hidden",
                stockFilterActive ? "border-brand bg-brand text-on-brand" : "border-muted",
              ].join(" ")}
            >
              {stockFilterActive && <Check className="size-3" strokeWidth={3.5} />}
            </span>
            <PackageCheck
              aria-hidden
              className="hidden size-5 md:@max-[600px]:block"
              strokeWidth={stockFilterActive ? 2.3 : 1.8}
            />
            <span className="md:hidden">Stok</span>
            <span className="hidden md:inline md:@max-[600px]:hidden">Ada stok</span>
          </button>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {announcedCount}
      </p>

      {displayedProducts.length === 0 ? (
        <div className="grid place-items-center border-b border-line py-14 text-center">
          <div className="max-w-xs px-4">
            {hasNoProductsAtAll ? (
              <>
                <PackagePlus className="mx-auto size-8 text-muted" aria-hidden />
                <p className="mt-2 text-[16px] font-semibold">Belum ada produk</p>
                <p className="mt-1 text-[14px] leading-relaxed text-muted">
                  Toko ini belum punya produk. Tambahkan produk pertama agar bisa dijual
                  di kasir.
                </p>
                {canAddProducts ? (
                  <Link
                    to="/produk"
                    className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                  >
                    <PackagePlus className="size-4" aria-hidden />
                    Tambah produk pertama
                  </Link>
                ) : (
                  <p className="mt-3 text-[13px] leading-relaxed text-muted">
                    Minta pemilik atau admin menambah produk di menu Produk.
                  </p>
                )}
              </>
            ) : (
              <>
                <PackageSearch className="mx-auto size-7 text-muted" aria-hidden />
                <p className="mt-2 text-[16px] font-semibold">Produk tidak ditemukan</p>
                <p className="mt-1 text-[14px] text-muted">
                  {query.trim()
                    ? `Tidak ada yang cocok dengan “${query.trim()}”. Periksa ejaan atau scan barcode.`
                    : "Belum ada produk di kategori ini."}
                  {stockFilterActive ? " Filter “ada stok” sedang aktif." : ""}
                </p>
                {query.trim() && canManageProducts && (
                  <Link
                    to="/produk"
                    className="mt-3 inline-flex h-11 items-center rounded-[6px] border border-line px-4 text-[15px] font-semibold text-brand transition-colors hover:bg-surface-muted"
                  >
                    Tambah produk di menu Produk
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 border-l border-line @min-[500px]:grid-cols-3 @min-[680px]:grid-cols-4 [&>*]:border-b [&>*]:border-r [&>*]:border-line">
          {displayedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              quantity={getQuantity(product.id)}
              hasModifiers={hasModifiers?.(product) ?? false}
              onAdd={onAdd}
            />
          ))}
        </div>
      )}
    </section>
  );
}

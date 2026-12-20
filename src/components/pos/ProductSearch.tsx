import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ScanBarcode, Search, TriangleAlert, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { Product } from "../../data/mock";
import { formatNumber, formatRupiah } from "../../lib/format";
import { allowsDecimalQty, parseQtyInput } from "../../lib/cart";
import { searchProducts } from "../../lib/search";
import HighlightedText from "./HighlightedText";

type ProductSearchProps = {
  products: Product[];
  query: string;
  onQueryChange: (value: string) => void;
  onAdd: (product: Product, amount?: number) => boolean;
  onScan: () => void;
  getQuantity: (productId: string) => number;
  focusSignal?: number;
};

export function isDialogOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector('[aria-modal="true"]') !== null;
}

/**
 * Pengali di depan kata kunci: "24*kopi", "24x kopi", "0,5*telur".
 * Mengembalikan jumlah (1 bila tidak ada) dan kata kunci tanpa pengali.
 */
export function parseQuantityQuery(raw: string): { amount: number; keyword: string } {
  const match = raw.match(/^\s*([\d.,]+)\s*[*xX×]\s*(.*)$/);
  if (!match) return { amount: 1, keyword: raw.trim() };
  const amount = parseQtyInput(match[1], "kg");
  return { amount: amount > 0 ? amount : 1, keyword: match[2].trim() };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export default function ProductSearch({
  products,
  query,
  onQueryChange,
  onAdd,
  onScan,
  getQuantity,
  focusSignal,
}: ProductSearchProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const { amount, keyword } = parseQuantityQuery(query);
  const results = useMemo(() => searchProducts(products, keyword, 8), [products, keyword]);
  const showPanel = open && keyword.length > 0;

  useEffect(() => {
    setActiveIndex(0);
    setNotice(null);
  }, [keyword]);

  useEffect(() => {
    if (focusSignal === undefined || focusSignal === 0) return;
    // setTimeout (bukan requestAnimationFrame) supaya tetap jalan walau tab
    // tidak sedang tampil; cukup menunggu render selesai.
    const timer = window.setTimeout(() => {
      if (window.matchMedia("(pointer: fine)").matches) {
        inputRef.current?.focus();
      } else {
        // Fokus aman tanpa membuka keyboard virtual, termasuk saat pesanan kosong.
        const orderButton = document.querySelector<HTMLButtonElement>("[data-order-trigger]");
        const target = orderButton && !orderButton.disabled && orderButton.offsetParent !== null
          ? orderButton
          : wrapperRef.current?.querySelector<HTMLButtonElement>("[data-search-scan]");
        target?.focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focusSignal]);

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
      if (event.key !== "F2" || isDialogOpen()) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
      if (query.trim().length > 0) setOpen(true);
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [query]);

  // Scanner USB "mengetik" barcode + Enter. Kalau fokus sedang tidak di kolom
  // isian dan tidak ada dialog, arahkan ketikan itu ke pencarian agar scan
  // tidak pernah hilang (mis. fokus tertinggal di tombol setelah transaksi).
  useEffect(() => {
    const handleStrayKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.length !== 1 || event.key === " ") return;
      if (isDialogOpen() || isTypingTarget(event.target)) return;
      inputRef.current?.focus();
    };

    window.addEventListener("keydown", handleStrayKey, true);
    return () => window.removeEventListener("keydown", handleStrayKey, true);
  }, []);

  const addAndReset = (product: Product) => {
    if (product.stock <= 0) {
      setNotice(`${product.name} stoknya habis.`);
      return;
    }
    if (getQuantity(product.id) >= product.stock) {
      setNotice(`Stok ${product.name} tinggal ${formatNumber(product.stock, 2)} ${product.unit}, semuanya sudah di pesanan.`);
      return;
    }
    if (!onAdd(product, amount)) return;
    // Siap untuk scan/ketik berikutnya tanpa menyentuh mouse.
    onQueryChange("");
    setOpen(false);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (query.length > 0) {
        onQueryChange("");
        setOpen(false);
      } else {
        inputRef.current?.blur();
      }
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
      if (product) addAndReset(product);
    }
  };

  const handleChange = (value: string) => {
    onQueryChange(value);
    setOpen(value.trim().length > 0);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex h-12 items-center rounded-[6px] border-[1.5px] border-foreground/80 bg-surface focus-within:border-brand">
        <Search className="pointer-events-none ml-3 size-[18px] shrink-0 text-muted" aria-hidden />

        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Cari produk"
          aria-autocomplete="list"
          aria-expanded={showPanel}
          aria-controls="product-search-results"
          aria-activedescendant={
            showPanel && results[activeIndex] ? `product-option-${results[activeIndex].id}` : undefined
          }
          value={query}
          onChange={(event) => {
            event.currentTarget.dataset.cartUndo = "false";
            handleChange(event.target.value);
          }}
          onFocus={(event) => {
            event.currentTarget.dataset.cartUndo = "true";
            setOpen(query.trim().length > 0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Cari produk atau 3*kopi"
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[16px] outline-none placeholder:text-muted focus-visible:outline-none"
        />

        {query.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              handleChange("");
              inputRef.current?.focus();
            }}
            className="grid size-11 shrink-0 place-items-center text-muted transition-colors hover:text-foreground"
            aria-label="Hapus pencarian"
          >
            <X className="size-[18px]" />
          </button>
        ) : (
          <kbd className="mr-2 hidden rounded-[4px] border border-line px-1.5 text-[12px] font-semibold text-muted sm:block">
            F2
          </kbd>
        )}

        <button
          type="button"
          onClick={onScan}
          data-search-scan
          className="mr-1 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[4px] border-[1.5px] border-foreground/80 px-3 text-[14px] font-bold text-foreground transition-colors hover:bg-surface-muted"
          aria-label="Scan barcode (F3)"
        >
          <ScanBarcode className="size-[18px]" aria-hidden />
          Scan
          <kbd className="hidden rounded-[4px] border border-current/40 px-1 text-[12px] font-semibold sm:inline">F3</kbd>
        </button>
      </div>

      {notice && (
        <p role="status" className="mt-1.5 flex items-start gap-1.5 text-[14px] font-medium text-warning">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Peringatan: {notice}</span>
        </p>
      )}

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-[6px] border border-line bg-surface shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)] dark:border-muted">
          {results.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <p className="text-[15px] font-semibold">Produk tidak ditemukan</p>
              <p className="mx-auto mt-1 max-w-xs text-[14px] leading-relaxed text-muted">
                Tidak ada yang cocok dengan{" "}
                <span className="font-semibold text-foreground">“{keyword}”</span>. Periksa ejaan,
                atau tambahkan produk baru.
              </p>
              <Link
                to="/produk"
                className="mt-3 inline-flex h-11 items-center rounded-[6px] border border-line px-4 text-[15px] font-semibold text-brand transition-colors hover:bg-surface-muted"
              >
                Tambah produk di menu Produk
              </Link>
            </div>
          ) : (
            <>
              <ul
                id="product-search-results"
                role="listbox"
                aria-label="Hasil pencarian produk"
                className="scrollbar-thin max-h-[20rem] divide-y divide-line overflow-y-auto"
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
                        aria-disabled={soldOut}
                        onMouseMove={() => setActiveIndex(index)}
                        onClick={() => addAndReset(product)}
                        className={[
                          "flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left transition-colors",
                          active ? "bg-brand-soft" : "",
                          soldOut ? "cursor-not-allowed" : "cursor-pointer",
                        ].join(" ")}
                      >
                        <span className="min-w-0 flex-1">
                          <span
                            className={[
                              "block truncate text-[15px] font-semibold",
                              soldOut ? "text-muted" : "",
                            ].join(" ")}
                          >
                            <HighlightedText text={product.name} keyword={keyword} />
                          </span>
                          <span className="block truncate text-[13px] text-muted">
                            {product.sku} · {product.unit} · stok {formatNumber(product.stock, 2)}
                          </span>
                        </span>

                        <span className="shrink-0 text-right">
                          <span
                            className={[
                              "block text-[15px] font-bold tabular",
                              soldOut ? "text-muted" : "text-brand",
                            ].join(" ")}
                          >
                            {formatRupiah(product.price)}
                            {allowsDecimalQty(product.unit) && (
                              <span className="text-[13px] font-normal text-muted">/{product.unit}</span>
                            )}
                          </span>
                          {active && amount !== 1 && (
                            <span className="block text-[13px] font-semibold text-brand tabular">
                              ×{formatNumber(amount, 2)}
                            </span>
                          )}
                          {soldOut ? (
                            <span className="block text-[13px] font-semibold text-danger">Stok habis</span>
                          ) : quantity > 0 ? (
                            <span className="block text-[13px] font-semibold text-brand">
                              {formatNumber(quantity, 2)} di pesanan
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <p className="hidden border-t border-line px-3 py-1.5 text-[13px] text-muted sm:block">
                {results.length} hasil
                {amount !== 1 ? ` · Enter tambah ${formatNumber(amount, 2)} sekaligus` : " · ↑ ↓ pilih · Enter tambah"}
                {" · Esc bersihkan"}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

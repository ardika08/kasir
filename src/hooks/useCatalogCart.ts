import { useCallback, useEffect, useMemo, useState } from "react";
import type { SelectedModifier } from "../data/modifiers";
import { normalizeQty } from "../lib/cart";
import {
  CATALOG_MAX_QTY,
  catalogCartItemCount,
  catalogCartSubtotal,
  catalogLineKey,
  decreaseCatalogQty,
  loadCatalogCart,
  nextCatalogQty,
  saveCatalogCart,
  type CatalogCartLine,
  type CatalogCartUnavailableLine,
} from "../lib/catalog-cart";
import { lineKeyFor } from "../lib/modifiers";
import { catalogProductUnit, type PublicCatalogProduct } from "../lib/public-catalog-api";

/**
 * Keranjang publik per slug. `products` bernilai null selama katalog belum
 * selesai dimuat, supaya isi keranjang tersimpan tidak tertimpa daftar kosong.
 * Identitas baris = produk + pilihan (topping); fungsi baris memakai key itu.
 */
export function useCatalogCart(slug: string, products: PublicCatalogProduct[] | null) {
  const [lines, setLines] = useState<CatalogCartLine[]>([]);
  const [unavailable, setUnavailable] = useState<CatalogCartUnavailableLine[]>([]);
  const [hydratedSlug, setHydratedSlug] = useState<string | null>(null);

  // Produk datang dari API (async): cocokkan ulang keranjang setiap daftar berubah.
  useEffect(() => {
    if (products === null || slug === "") return;
    const next = loadCatalogCart(slug, products);
    setLines(next.lines);
    setUnavailable(next.unavailable);
    setHydratedSlug(slug);
  }, [slug, products]);

  useEffect(() => {
    if (products === null || hydratedSlug !== slug) return;
    saveCatalogCart(slug, lines, unavailable);
  }, [slug, products, hydratedSlug, lines, unavailable]);

  /** Tambah produk; kombinasi pilihan yang sama digabung. */
  const addProduct = useCallback(
    (product: PublicCatalogProduct, modifiers?: SelectedModifier[], qty = 1) => {
      if (!product.available) return;
      const key = lineKeyFor(product.id, modifiers);
      const unit = catalogProductUnit(product);
      const amount = normalizeQty(qty, unit);
      if (amount <= 0) return;

      setUnavailable((current) => current.filter((line) => line.key !== key));
      setLines((current) => {
        const existing = current.find((line) => catalogLineKey(line) === key);
        if (!existing) {
          return [
            ...current,
            {
              product,
              qty: Math.min(amount, CATALOG_MAX_QTY),
              ...(modifiers && modifiers.length > 0 ? { modifiers } : {}),
            },
          ];
        }
        const nextQty =
          amount === 1
            ? nextCatalogQty(existing.qty, product)
            : Math.min(normalizeQty(existing.qty + amount, unit), CATALOG_MAX_QTY);
        if (nextQty === existing.qty) return current;
        return current.map((line) =>
          catalogLineKey(line) === key ? { ...line, product, qty: nextQty } : line,
        );
      });
    },
    [],
  );

  const increase = useCallback((key: string) => {
    setLines((current) =>
      current.map((line) => {
        if (catalogLineKey(line) !== key) return line;
        const nextQty = nextCatalogQty(line.qty, line.product);
        return nextQty === line.qty ? line : { ...line, qty: nextQty };
      }),
    );
  }, []);

  const decrease = useCallback((key: string) => {
    setLines((current) =>
      current.flatMap((line) => {
        if (catalogLineKey(line) !== key) return [line];
        const nextQty = decreaseCatalogQty(line.qty, line.product);
        return nextQty <= 0 ? [] : [{ ...line, qty: nextQty }];
      }),
    );
  }, []);

  const remove = useCallback((key: string) => {
    setLines((current) => current.filter((line) => catalogLineKey(line) !== key));
  }, []);

  const removeUnavailable = useCallback((key: string) => {
    setUnavailable((current) => current.filter((line) => line.key !== key));
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    setUnavailable([]);
    if (slug !== "") saveCatalogCart(slug, []);
  }, [slug]);

  /** Total qty produk di semua baris (badge kartu). */
  const getQuantity = useCallback(
    (productId: string) =>
      lines.reduce((sum, line) => (line.product.id === productId ? sum + line.qty : sum), 0),
    [lines],
  );

  const itemCount = useMemo(() => catalogCartItemCount(lines), [lines]);
  const subtotal = useMemo(() => catalogCartSubtotal(lines), [lines]);

  return {
    lines,
    unavailable,
    hasUnavailable: unavailable.length > 0,
    hydrated: products !== null && hydratedSlug === slug,
    getQuantity,
    addProduct,
    increase,
    decrease,
    remove,
    removeUnavailable,
    clear,
    itemCount,
    subtotal,
  };
}

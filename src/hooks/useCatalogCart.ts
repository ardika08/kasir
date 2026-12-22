import { useCallback, useEffect, useMemo, useState } from "react";
import {
  catalogCartItemCount,
  catalogCartSubtotal,
  decreaseCatalogQty,
  loadCatalogCart,
  nextCatalogQty,
  saveCatalogCart,
  type CatalogCartLine,
  type CatalogCartUnavailableLine,
} from "../lib/catalog-cart";
import type { PublicCatalogProduct } from "../lib/public-catalog-api";

/**
 * Keranjang publik per slug. `products` bernilai null selama katalog belum
 * selesai dimuat, supaya isi keranjang tersimpan tidak tertimpa daftar kosong.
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

  const addProduct = useCallback((product: PublicCatalogProduct) => {
    if (!product.available) return;

    setUnavailable((current) => current.filter((line) => line.productId !== product.id));
    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (!existing) {
        return [...current, { product, qty: 1 }];
      }
      const nextQty = nextCatalogQty(existing.qty, product);
      if (nextQty === existing.qty) return current;
      return current.map((line) =>
        line.product.id === product.id ? { ...line, product, qty: nextQty } : line,
      );
    });
  }, []);

  const increase = useCallback((productId: string) => {
    setLines((current) =>
      current.map((line) => {
        if (line.product.id !== productId) return line;
        const nextQty = nextCatalogQty(line.qty, line.product);
        return nextQty === line.qty ? line : { ...line, qty: nextQty };
      }),
    );
  }, []);

  const decrease = useCallback((productId: string) => {
    setLines((current) =>
      current.flatMap((line) => {
        if (line.product.id !== productId) return [line];
        const nextQty = decreaseCatalogQty(line.qty, line.product);
        return nextQty <= 0 ? [] : [{ ...line, qty: nextQty }];
      }),
    );
  }, []);

  const remove = useCallback((productId: string) => {
    setLines((current) => current.filter((line) => line.product.id !== productId));
  }, []);

  const removeUnavailable = useCallback((productId: string) => {
    setUnavailable((current) => current.filter((line) => line.productId !== productId));
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    setUnavailable([]);
    if (slug !== "") saveCatalogCart(slug, []);
  }, [slug]);

  const getQuantity = useCallback(
    (productId: string) => lines.find((line) => line.product.id === productId)?.qty ?? 0,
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

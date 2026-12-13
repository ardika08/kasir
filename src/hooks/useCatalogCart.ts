import { useEffect, useState } from "react";
import type { InventoryProduct } from "../data/inventory";
import {
  loadCatalogCart,
  saveCatalogCart,
  type CatalogCartLine,
} from "../lib/catalog-cart";

export function useCatalogCart(products: InventoryProduct[]) {
  const [lines, setLines] = useState<CatalogCartLine[]>(() =>
    loadCatalogCart(products),
  );

  useEffect(() => {
    saveCatalogCart(lines);
  }, [lines]);

  const addProduct = (product: InventoryProduct) => {
    if (product.isActive === false || product.stock <= 0) return;

    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id);

      if (!existing) {
        return [...current, { product, qty: 1 }];
      }

      if (existing.qty >= product.stock) return current;

      return current.map((line) =>
        line.product.id === product.id ? { ...line, qty: line.qty + 1 } : line,
      );
    });
  };

  const increase = (productId: string) => {
    setLines((current) =>
      current.map((line) => {
        if (line.product.id !== productId) return line;
        if (line.qty >= line.product.stock) return line;
        return { ...line, qty: line.qty + 1 };
      }),
    );
  };

  const decrease = (productId: string) => {
    setLines((current) =>
      current.flatMap((line) => {
        if (line.product.id !== productId) return [line];
        if (line.qty <= 1) return [];
        return [{ ...line, qty: line.qty - 1 }];
      }),
    );
  };

  const remove = (productId: string) => {
    setLines((current) => current.filter((line) => line.product.id !== productId));
  };

  const clear = () => setLines([]);

  const getQuantity = (productId: string) =>
    lines.find((line) => line.product.id === productId)?.qty ?? 0;

  const itemCount = lines.reduce((total, line) => total + line.qty, 0);
  const subtotal = lines.reduce(
    (total, line) => total + line.product.price * line.qty,
    0,
  );

  return {
    lines,
    getQuantity,
    addProduct,
    increase,
    decrease,
    remove,
    clear,
    itemCount,
    subtotal,
  };
}

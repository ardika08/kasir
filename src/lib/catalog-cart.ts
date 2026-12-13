import type { InventoryProduct } from "../data/inventory";
import { readStorage, writeStorage } from "./storage";

export const CATALOG_CART_STORAGE_KEY = "kasirpro:catalog-cart:v1";

export type CatalogCartLine = {
  product: InventoryProduct;
  qty: number;
};

type StoredCatalogCart = {
  version: 1;
  items: {
    productId: string;
    qty: number;
  }[];
};

export function loadCatalogCart(products: InventoryProduct[]): CatalogCartLine[] {
  const stored = readStorage<Partial<StoredCatalogCart> | null>(
    CATALOG_CART_STORAGE_KEY,
    null,
  );

  if (!stored || stored.version !== 1 || !Array.isArray(stored.items)) {
    return [];
  }

  const productMap = new Map(products.map((product) => [product.id, product]));

  return stored.items.flatMap((item): CatalogCartLine[] => {
    const product = productMap.get(item.productId);
    const qty = Math.trunc(Number(item.qty));

    if (
      !product ||
      product.isActive === false ||
      product.stock <= 0 ||
      !Number.isFinite(qty) ||
      qty < 1
    ) {
      return [];
    }

    return [{ product, qty: Math.min(qty, product.stock) }];
  });
}

export function saveCatalogCart(lines: CatalogCartLine[]): void {
  const payload: StoredCatalogCart = {
    version: 1,
    items: lines.map((line) => ({
      productId: line.product.id,
      qty: line.qty,
    })),
  };

  writeStorage(CATALOG_CART_STORAGE_KEY, payload);
}

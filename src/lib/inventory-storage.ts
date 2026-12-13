import { inventoryProducts, type InventoryProduct } from "../data/inventory";
import { readStorage, writeStorage } from "./storage";

export const INVENTORY_STORAGE_KEY = "kasirpro:inventory:v1";

type StoredInventory = {
  version: 1;
  products: InventoryProduct[];
};

export function createInventoryProductId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `prd-${crypto.randomUUID()}`;
  }

  return `prd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateSku(categoryId: string): string {
  const prefixes: Record<string, string> = {
    minuman: "MIN",
    makanan: "MKN",
    snack: "SNK",
    sembako: "SMB",
  };
  const prefix = prefixes[categoryId] ?? "PRD";

  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function loadInventoryProducts(): InventoryProduct[] {
  const stored = readStorage<Partial<StoredInventory> | null>(INVENTORY_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.products)) {
    return inventoryProducts;
  }

  return stored.products
    .filter(
      (product) =>
        product !== null &&
        typeof product === "object" &&
        typeof product.id === "string" &&
        typeof product.name === "string",
    )
    .map((product) => ({
      ...product,
      costPrice: Number(product.costPrice) || 0,
      minStock: Number(product.minStock) || 0,
      sold30d: Number(product.sold30d) || 0,
      isActive: product.isActive ?? true,
      supplierName: product.supplierName ?? null,
      supplierId: product.supplierId ?? null,
      imageUrl: product.imageUrl,
    }));
}

export function saveInventoryProducts(products: InventoryProduct[]): void {
  const payload: StoredInventory = { version: 1, products };
  writeStorage(INVENTORY_STORAGE_KEY, payload);
}

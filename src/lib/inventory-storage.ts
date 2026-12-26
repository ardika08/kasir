import { inventoryProducts, type InventoryProduct } from "../data/inventory";
import { readStorage, resolveStorageKey, usesSampleCatalogFallback, writeStorage } from "./storage";
import { stableUuidFromString } from "./uuid";

export const INVENTORY_STORAGE_KEY = "kasirpro:inventory:v1";
export const INVENTORY_CHANGED_EVENT = "kasirpro:inventory-changed";

type StoredInventory = {
  version: 1;
  products: InventoryProduct[];
};

export function createInventoryProductId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return stableUuidFromString(`product:${Date.now()}-${Math.random()}`);
}

/** SKU otomatis; awalan mengikuti nama kategori (mis. "Minuman" -> MIN), selain itu PRD. */
export function generateSku(categoryName: string): string {
  const prefixes: Record<string, string> = {
    minuman: "MIN",
    makanan: "MKN",
    snack: "SNK",
    sembako: "SMB",
  };
  const prefix = prefixes[categoryName.trim().toLowerCase()] ?? "PRD";

  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function loadInventoryProducts(): InventoryProduct[] {
  const stored = readStorage<Partial<StoredInventory> | null>(INVENTORY_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.products)) {
    return usesSampleCatalogFallback() ? inventoryProducts : [];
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
      unitId: product.unitId ?? null,
      imageUrl: product.imageUrl,
      modifierGroupIds: Array.isArray(product.modifierGroupIds)
        ? product.modifierGroupIds.filter((id): id is string => typeof id === "string")
        : undefined,
    }));
}

function notifyInventoryChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(INVENTORY_CHANGED_EVENT));
}

export function saveInventoryProducts(products: InventoryProduct[]): void {
  const payload: StoredInventory = { version: 1, products };
  writeStorage(INVENTORY_STORAGE_KEY, payload);
  notifyInventoryChanged();
}

export function subscribeInventoryProducts(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocal = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === resolveStorageKey(INVENTORY_STORAGE_KEY)) listener();
  };

  window.addEventListener(INVENTORY_CHANGED_EVENT, handleLocal);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(INVENTORY_CHANGED_EVENT, handleLocal);
    window.removeEventListener("storage", handleStorage);
  };
}

/** Kurangi stok sejumlah qty (dukung desimal). Mengembalikan produk baru atau null bila tidak ditemukan. */
export function decrementProductStock(productId: string, qty: number): InventoryProduct | null {
  const products = loadInventoryProducts();
  const amount = Math.abs(Number(qty) || 0);
  if (amount <= 0) return null;

  let updated: InventoryProduct | null = null;

  const next = products.map((product) => {
    if (product.id !== productId) return product;
    const remaining = Math.max(0, Math.round((product.stock - amount) * 1000) / 1000);
    updated = { ...product, stock: remaining };
    return updated;
  });

  if (!updated) return null;

  saveInventoryProducts(next);
  return updated;
}

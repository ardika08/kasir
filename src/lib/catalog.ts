import type { InventoryProduct } from "../data/inventory";
import type { ApiProduct } from "./api";
import { loadInventoryProducts, saveInventoryProducts } from "./inventory-storage";
import { readStorage, writeStorage } from "./storage";

export const CATALOG_MAP_STORAGE_KEY = "kasirpro:catalog-map:v1";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StoredCatalogMap = {
  version: 1;
  /** id produk lokal/frontend -> id produk backend (UUID). */
  links: Record<string, string>;
};

export type PendingStockItem = {
  productId: string;
  qty: number;
};

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function loadCatalogMap(): Record<string, string> {
  const stored = readStorage<Partial<StoredCatalogMap> | null>(CATALOG_MAP_STORAGE_KEY, null);
  if (!stored || stored.version !== 1 || !stored.links || typeof stored.links !== "object") {
    return {};
  }

  const links: Record<string, string> = {};
  for (const [key, value] of Object.entries(stored.links)) {
    if (typeof value === "string" && isUuid(value)) {
      links[key] = value;
    }
  }
  return links;
}

function saveCatalogMap(links: Record<string, string>): void {
  const payload: StoredCatalogMap = { version: 1, links };
  writeStorage(CATALOG_MAP_STORAGE_KEY, payload);
}

/** Petakan id produk frontend (mis. prd-001) ke id produk backend (UUID). */
export function resolveBackendProductId(frontendProductId: string): string {
  const links = loadCatalogMap();
  if (links[frontendProductId]) return links[frontendProductId];
  return frontendProductId;
}

/** Petakan id produk backend (UUID) kembali ke id produk lokal/frontend. */
export function resolveFrontendProductId(backendProductId: string): string {
  const links = loadCatalogMap();
  for (const [frontendId, linkedBackendId] of Object.entries(links)) {
    if (linkedBackendId === backendProductId) return frontendId;
  }
  return backendProductId;
}

const DEFAULT_TINT = "from-slate-100 to-slate-50 dark:from-slate-500/15 dark:to-slate-500/5";

/**
 * Ubah katalog produk dari backend menjadi cache inventory frontend.
 * - Mempertahankan id lokal yang sudah dikenal (berdasarkan peta id / SKU / barcode / nama)
 *   supaya keranjang & open bill lama tetap valid, dan mencatat pemetaan id ke backend.
 * - Stok server dianggap kebenaran, lalu dikurangi qty transaksi lokal yang masih menunggu
 *   (belum failed) agar stok yang sudah terpotong di perangkat tidak melonjak kembali.
 */
export function applyPulledCatalog(
  apiProducts: ApiProduct[],
  pendingItems: PendingStockItem[],
): InventoryProduct[] {
  const existingProducts = loadInventoryProducts();
  const oldLinks = loadCatalogMap();

  const existingById = new Map(existingProducts.map((product) => [product.id, product]));
  const existingByBarcode = new Map<string, InventoryProduct>();
  const existingBySku = new Map<string, InventoryProduct>();
  const existingByName = new Map<string, InventoryProduct>();
  for (const product of existingProducts) {
    if (product.barcode) existingByBarcode.set(product.barcode, product);
    if (product.sku) existingBySku.set(product.sku, product);
    existingByName.set(product.name.toLowerCase(), product);
  }

  const reverseLinks = new Map<string, string>();
  for (const [frontendId, backendId] of Object.entries(oldLinks)) {
    if (!reverseLinks.has(backendId)) reverseLinks.set(backendId, frontendId);
  }

  const nextLinks: Record<string, string> = { ...oldLinks };
  const mapped: InventoryProduct[] = [];

  for (const api of apiProducts) {
    if (api.deleted_at) continue;

    const matched =
      (api.barcode ? existingByBarcode.get(api.barcode) : undefined) ??
      (api.sku ? existingBySku.get(api.sku) : undefined) ??
      existingByName.get(api.name.toLowerCase()) ??
      (reverseLinks.has(api.id) ? existingById.get(reverseLinks.get(api.id)!) : undefined);

    const frontendId = reverseLinks.get(api.id) ?? matched?.id ?? api.id;
    const meta = existingById.get(frontendId) ?? matched;

    nextLinks[frontendId] = api.id;

    const pendingQty = pendingItems.reduce((sum, item) => {
      const sameProduct =
        item.productId === api.id ||
        item.productId === frontendId ||
        item.productId === matched?.id ||
        resolveBackendProductId(item.productId) === api.id;
      return sameProduct ? sum + item.qty : sum;
    }, 0);

    const serverStock = Math.max(0, Number(api.stock) || 0);
    const price = Math.max(0, Math.round(Number(api.price) || 0));

    mapped.push({
      id: frontendId,
      name: api.name,
      sku: api.sku ?? meta?.sku ?? "",
      barcode: api.barcode ?? meta?.barcode ?? "",
      price,
      stock: Math.max(0, Math.round((serverStock - pendingQty) * 1000) / 1000),
      unit: api.unit_abbreviation || meta?.unit || "pcs",
      categoryId: meta?.categoryId ?? "lainnya",
      emoji: meta?.emoji ?? "📦",
      tint: meta?.tint ?? DEFAULT_TINT,
      costPrice: meta?.costPrice ?? Math.round(price * 0.68),
      minStock: Math.max(0, Math.round(Number(api.min_stock) || 0)),
      isActive: api.is_active !== false,
      supplierId: api.supplier_id ?? null,
      supplierName: api.supplier_name ?? null,
      sold30d: meta?.sold30d ?? 0,
      imageUrl: api.image_url ?? undefined,
    });
  }

  saveCatalogMap(nextLinks);
  saveInventoryProducts(mapped);
  return mapped;
}

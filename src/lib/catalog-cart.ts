import { normalizeQty, qtyDecreaseStep } from "./cart";
import {
  catalogLineSubtotal,
  catalogProductUnit,
  type PublicCatalogProduct,
} from "./public-catalog-api";

const CATALOG_CART_KEY_PREFIX = "kasirpro:catalog-cart:";

/** Batas jumlah per item, sama dengan validasi server (`StorePublicOrderRequest`). */
export const CATALOG_MAX_QTY = 10_000;

export type CatalogCartLine = {
  product: PublicCatalogProduct;
  qty: number;
};

export type CatalogCartUnavailableLine = {
  productId: string;
  name: string | null;
  unit: string | null;
  qty: number;
  product: PublicCatalogProduct | null;
};

export type CatalogCartSnapshot = {
  lines: CatalogCartLine[];
  unavailable: CatalogCartUnavailableLine[];
};

type StoredCatalogCartItem = {
  productId: string;
  qty: number;
  name?: string;
  unit?: string;
};

type StoredCatalogCart = {
  version: 1;
  items: StoredCatalogCartItem[];
};

/**
 * Keranjang publik disimpan per slug di luar namespace toko (`kasirpro:store:<id>:...`)
 * agar pembeli tanpa sesi dan staf yang membuka katalog tidak saling menimpa.
 * Key lama `kasirpro:catalog-cart:v1` sengaja tidak dibaca lagi.
 */
export function catalogCartStorageKey(slug: string): string {
  return `${CATALOG_CART_KEY_PREFIX}${slug}:v1`;
}

function readRaw(slug: string): Partial<StoredCatalogCart> | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(catalogCartStorageKey(slug));
    if (!raw) return null;
    return JSON.parse(raw) as Partial<StoredCatalogCart>;
  } catch {
    return null;
  }
}

function writeRaw(slug: string, value: StoredCatalogCart): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(catalogCartStorageKey(slug), JSON.stringify(value));
  } catch {
    // Penyimpanan bisa diblokir; keranjang tetap jalan di memori.
  }
}

/**
 * Baca keranjang tersimpan lalu cocokkan dengan produk terbaru dari server.
 * Produk yang hilang dari katalog atau sudah tidak tersedia dipisah ke daftar
 * `unavailable` agar tidak diam-diam terkirim atau terhapus.
 */
export function loadCatalogCart(
  slug: string,
  products: PublicCatalogProduct[],
): CatalogCartSnapshot {
  const stored = readRaw(slug);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.items)) {
    return { lines: [], unavailable: [] };
  }

  const productMap = new Map(products.map((product) => [product.id, product]));
  const lines: CatalogCartLine[] = [];
  const unavailable: CatalogCartUnavailableLine[] = [];

  for (const item of stored.items) {
    if (!item || typeof item.productId !== "string") continue;

    const rawQty = Number(item.qty);
    if (!Number.isFinite(rawQty) || rawQty <= 0) continue;

    const product = productMap.get(item.productId);

    if (!product) {
      unavailable.push({
        productId: item.productId,
        name: typeof item.name === "string" && item.name.trim() !== "" ? item.name : null,
        unit: typeof item.unit === "string" && item.unit.trim() !== "" ? item.unit : null,
        qty: Math.min(rawQty, CATALOG_MAX_QTY),
        product: null,
      });
      continue;
    }

    const unit = catalogProductUnit(product);
    const qty = normalizeQty(rawQty, unit);

    if (!Number.isFinite(qty) || qty <= 0) continue;

    if (!product.available) {
      unavailable.push({
        productId: product.id,
        name: product.name,
        unit,
        qty: Math.min(qty, CATALOG_MAX_QTY),
        product,
      });
      continue;
    }

    lines.push({ product, qty: Math.min(qty, CATALOG_MAX_QTY) });
  }

  return { lines, unavailable };
}

export function saveCatalogCart(
  slug: string,
  lines: CatalogCartLine[],
  unavailable: CatalogCartUnavailableLine[] = [],
): void {
  writeRaw(slug, {
    version: 1,
    items: [
      ...lines.map((line) => ({
        productId: line.product.id,
        qty: line.qty,
        name: line.product.name,
        unit: catalogProductUnit(line.product),
      })),
      ...unavailable.map((line) => ({
        productId: line.productId,
        qty: line.qty,
        ...(line.name ? { name: line.name } : {}),
        ...(line.unit ? { unit: line.unit } : {}),
      })),
    ],
  });
}

export function nextCatalogQty(current: number, product: PublicCatalogProduct): number {
  if (!product.available) return current;
  const unit = catalogProductUnit(product);
  return Math.min(normalizeQty(current + 1, unit), CATALOG_MAX_QTY);
}

export function decreaseCatalogQty(current: number, product: PublicCatalogProduct): number {
  const unit = catalogProductUnit(product);
  const step = qtyDecreaseStep(current, unit);
  if (current <= step) return 0;
  return Math.max(0, normalizeQty(current - step, unit));
}

export function catalogCartSubtotal(lines: CatalogCartLine[]): number {
  return lines.reduce((total, line) => total + catalogLineSubtotal(line.product, line.qty), 0);
}

export function catalogCartItemCount(lines: CatalogCartLine[]): number {
  return lines.reduce((total, line) => total + line.qty, 0);
}

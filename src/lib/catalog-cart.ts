import type { ModifierGroup, SelectedModifier } from "../data/modifiers";
import { normalizeQty, qtyDecreaseStep } from "./cart";
import { lineKeyFor, modifiersTotal, sanitizeModifiers } from "./modifiers";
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
  /** Pilihan (topping) baris ini; harga & nama dari katalog (server tetap otoritatif). */
  modifiers?: SelectedModifier[];
};

export type CatalogCartUnavailableLine = {
  /** Identitas baris (produk + pilihan). */
  key: string;
  productId: string;
  name: string | null;
  unit: string | null;
  qty: number;
  product: PublicCatalogProduct | null;
  modifiers?: SelectedModifier[];
  /** Penyebab: produk habis/hilang atau pilihan sudah tidak tersedia. */
  reason: "product" | "modifier";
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
  modifiers?: SelectedModifier[];
};

type StoredCatalogCart = {
  version: 1;
  items: StoredCatalogCartItem[];
};

export function catalogLineKey(line: { product: { id: string }; modifiers?: SelectedModifier[] }): string {
  return lineKeyFor(line.product.id, line.modifiers);
}

/** Grup pilihan katalog dalam bentuk yang dipakai panel pilihan. */
export function catalogProductGroups(product: PublicCatalogProduct): ModifierGroup[] {
  return [...(product.modifier_groups ?? [])]
    .filter((group) => group && Array.isArray(group.options) && group.options.length > 0)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((group) => {
      const maxSelect = Math.max(1, Math.round(Number(group.max_select) || 1));
      return {
        id: group.id,
        name: group.name,
        minSelect: Math.min(maxSelect, Math.max(0, Math.round(Number(group.min_select) || 0))),
        maxSelect,
        sortOrder: group.sort_order,
        options: [...group.options]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((option) => ({
            id: option.id,
            name: option.name,
            price: Math.max(0, Math.round(Number(option.price) || 0)),
            isAvailable: option.is_available !== false,
            sortOrder: option.sort_order,
          })),
      };
    });
}

export function catalogLineTotal(line: CatalogCartLine): number {
  return catalogLineSubtotal(line.product, line.qty, modifiersTotal(line.modifiers));
}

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
 * Cocokkan pilihan tersimpan dengan katalog terbaru: harga/nama diperbarui dari
 * katalog; null bila ada opsi yang hilang/habis (server pasti menolak).
 */
function refreshModifiers(
  product: PublicCatalogProduct,
  stored: SelectedModifier[],
): SelectedModifier[] | null {
  if (stored.length === 0) return [];
  const groups = catalogProductGroups(product);
  const result: SelectedModifier[] = [];
  for (const group of groups) {
    for (const option of group.options) {
      if (!stored.some((modifier) => modifier.optionId === option.id)) continue;
      if (!option.isAvailable) return null;
      result.push({
        groupId: group.id,
        groupName: group.name,
        optionId: option.id,
        optionName: option.name,
        price: option.price,
      });
    }
  }
  return result.length === stored.length ? result : null;
}

/**
 * Baca keranjang tersimpan lalu cocokkan dengan produk terbaru dari server.
 * Produk yang hilang dari katalog, sudah tidak tersedia, atau pilihannya habis
 * dipisah ke daftar `unavailable` agar tidak diam-diam terkirim atau terhapus.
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

    const storedModifiers = sanitizeModifiers(item.modifiers);
    const key = lineKeyFor(item.productId, storedModifiers);
    if (lines.some((line) => catalogLineKey(line) === key) || unavailable.some((line) => line.key === key)) {
      continue;
    }
    const product = productMap.get(item.productId);

    if (!product) {
      unavailable.push({
        key,
        productId: item.productId,
        name: typeof item.name === "string" && item.name.trim() !== "" ? item.name : null,
        unit: typeof item.unit === "string" && item.unit.trim() !== "" ? item.unit : null,
        qty: Math.min(rawQty, CATALOG_MAX_QTY),
        product: null,
        ...(storedModifiers.length > 0 ? { modifiers: storedModifiers } : {}),
        reason: "product",
      });
      continue;
    }

    const unit = catalogProductUnit(product);
    const qty = normalizeQty(rawQty, unit);

    if (!Number.isFinite(qty) || qty <= 0) continue;

    const modifiers = refreshModifiers(product, storedModifiers);

    if (!product.available || modifiers === null) {
      unavailable.push({
        key,
        productId: product.id,
        name: product.name,
        unit,
        qty: Math.min(qty, CATALOG_MAX_QTY),
        product,
        ...(storedModifiers.length > 0 ? { modifiers: storedModifiers } : {}),
        reason: product.available ? "modifier" : "product",
      });
      continue;
    }

    lines.push({
      product,
      qty: Math.min(qty, CATALOG_MAX_QTY),
      ...(modifiers.length > 0 ? { modifiers } : {}),
    });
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
        ...(line.modifiers && line.modifiers.length > 0 ? { modifiers: line.modifiers } : {}),
      })),
      ...unavailable.map((line) => ({
        productId: line.productId,
        qty: line.qty,
        ...(line.name ? { name: line.name } : {}),
        ...(line.unit ? { unit: line.unit } : {}),
        ...(line.modifiers && line.modifiers.length > 0 ? { modifiers: line.modifiers } : {}),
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
  return lines.reduce((total, line) => total + catalogLineTotal(line), 0);
}

export function catalogCartItemCount(lines: CatalogCartLine[]): number {
  return lines.reduce((total, line) => total + line.qty, 0);
}

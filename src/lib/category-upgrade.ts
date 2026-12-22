import {
  CATEGORY_NAME_MAX,
  LEGACY_CATEGORY_NAMES,
  normalizeCategoryName,
  type CategoryOption,
} from "../data/categories";
import type { InventoryProduct } from "../data/inventory";
import { isLegacyCategoryRef } from "./catalog";
import { createCategoryId, loadCategories, saveCategories } from "./category-storage";
import { loadInventoryProducts, saveInventoryProducts } from "./inventory-storage";
import { loadSyncQueue, saveSyncQueue, type SyncQueueItem } from "./sync-queue";

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function createQueueId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function productUpsertPayload(product: InventoryProduct): Record<string, unknown> {
  return {
    isNew: false,
    product: {
      id: product.id,
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      unitId: product.unitId ?? null,
      unit: product.unit,
      categoryId: product.categoryId,
      supplierId: product.supplierId ?? null,
      supplierName: product.supplierName ?? null,
      price: product.price,
      costPrice: product.costPrice,
      stock: product.stock,
      minStock: product.minStock,
      isActive: product.isActive,
      imageUrl: product.imageUrl,
    },
  };
}

/**
 * Pindahkan produk lama yang masih memakai id kategori teks (mis. "minuman",
 * dari versi sebelum kategori disimpan di server) ke kategori toko bernama sama.
 * Kategori yang belum ada dibuat lalu dikirim lebih dulu di antrean, sehingga
 * tampilan tab Kasir tetap sama seperti sebelum pembaruan. Dijalankan sekali
 * per toko oleh pengelola katalog setelah tarik data server lengkap.
 */
export function upgradeLegacyCategories(): void {
  const categories = loadCategories();
  const knownIds = new Set(categories.map((category) => category.id));
  const products = loadInventoryProducts();

  const legacyRefs = new Map<string, string>();
  for (const product of products) {
    const ref = product.categoryId;
    if (!isLegacyCategoryRef(ref) || knownIds.has(ref)) continue;
    const key = ref.trim().toLowerCase();
    if (!legacyRefs.has(key)) legacyRefs.set(key, ref.trim());
  }

  if (legacyRefs.size === 0) {
    saveCategories(categories, { legacyUpgraded: true });
    return;
  }

  const nextCategories: CategoryOption[] = [...categories];
  const createdItems: SyncQueueItem[] = [];
  const targetByKey = new Map<string, string>();
  let maxOrder = nextCategories.reduce((max, category) => Math.max(max, category.sortOrder), 0);
  const now = new Date().toISOString();

  // Urutan kategori contoh lama dipertahankan (Minuman, Makanan, Snack, Sembako).
  const legacyOrder = Object.keys(LEGACY_CATEGORY_NAMES);
  const keys = [...legacyRefs.keys()].sort((a, b) => {
    const orderA = legacyOrder.indexOf(a);
    const orderB = legacyOrder.indexOf(b);
    return (orderA === -1 ? 99 : orderA) - (orderB === -1 ? 99 : orderB) || a.localeCompare(b);
  });

  for (const key of keys) {
    const name = (LEGACY_CATEGORY_NAMES[key] ?? legacyRefs.get(key) ?? key).slice(0, CATEGORY_NAME_MAX);
    const existing = nextCategories.find(
      (category) => normalizeCategoryName(category.name) === normalizeCategoryName(name),
    );

    if (existing) {
      targetByKey.set(key, existing.id);
      continue;
    }

    maxOrder += 1;
    const category: CategoryOption = { id: createCategoryId(), name, sortOrder: maxOrder };
    nextCategories.push(category);
    targetByKey.set(key, category.id);
    createdItems.push({
      id: createQueueId(),
      type: "category_upsert",
      createdAt: now,
      payload: { category: { id: category.id, backendId: null, name, sortOrder: maxOrder } },
      status: "pending",
    });
  }

  const targetFor = (ref: unknown): string | undefined =>
    typeof ref === "string" && isLegacyCategoryRef(ref) && !knownIds.has(ref)
      ? targetByKey.get(ref.trim().toLowerCase())
      : undefined;

  const productItems: SyncQueueItem[] = [];
  const nextProducts = products.map((product) => {
    const target = targetFor(product.categoryId);
    if (!target) return product;
    const updated = { ...product, categoryId: target };
    productItems.push({
      id: createQueueId(),
      type: "product_upsert",
      createdAt: now,
      payload: productUpsertPayload(updated),
      status: "pending",
    });
    return updated;
  });

  // Item produk lama di antrean yang masih membawa id teks ikut diarahkan ke kategori baru.
  const queue = loadSyncQueue().map((item) => {
    if (item.type !== "product_upsert") return item;
    const payload = asRecord(item.payload);
    const product = asRecord(payload.product ?? payload);
    const target = targetFor(product.categoryId);
    if (!target) return item;
    return payload.product
      ? { ...item, payload: { ...payload, product: { ...product, categoryId: target } } }
      : { ...item, payload: { ...payload, categoryId: target } };
  });

  // Kategori baru dikirim paling awal agar produk yang menunjuknya tidak ditolak.
  saveSyncQueue([...createdItems, ...queue, ...productItems]);
  saveCategories(nextCategories, { legacyUpgraded: true });
  saveInventoryProducts(nextProducts);
}

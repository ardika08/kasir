import { normalizeCategoryName, type CategoryOption } from "../data/categories";
import type { InventoryProduct } from "../data/inventory";
import type { Supplier } from "../data/suppliers";
import type { UnitOption } from "../data/units";
import type { ApiCategory, ApiProduct, ApiSupplier, ApiUnit } from "./api";
import { isLegacyCategoryUpgradeDone, loadCategories, saveCategories } from "./category-storage";
import {
  loadInventoryProducts,
  saveInventoryProducts,
} from "./inventory-storage";
import { readStorage, writeStorage } from "./storage";
import { loadSuppliers, saveSuppliers } from "./supplier-storage";
import { loadUnits, saveUnits } from "./unit-storage";
import { stableUuidFromString } from "./uuid";

export const CATALOG_MAP_STORAGE_KEY = "kasirpro:catalog-map:v1";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StoredCatalogMap = {
  version: 1;
  /** id produk lokal/frontend -> id produk backend (UUID). */
  links: Record<string, string>;
  /** id satuan lokal/frontend (atau singkatan) -> id satuan backend (UUID). */
  unitLinks?: Record<string, string>;
  /** id supplier lokal/frontend -> id supplier backend (UUID). */
  supplierLinks?: Record<string, string>;
  /** id kategori lokal/frontend -> id kategori backend (UUID). */
  categoryLinks?: Record<string, string>;
};

type CatalogMap = {
  links: Record<string, string>;
  unitLinks: Record<string, string>;
  supplierLinks: Record<string, string>;
  categoryLinks: Record<string, string>;
};

export type PendingStockItem = {
  productId: string;
  qty: number;
};

export type PendingStockDelta = {
  productId: string;
  delta: number;
};

/**
 * Perubahan lokal yang belum terkirim; dipakai agar tarik data server tidak
 * menimpa data yang masih menunggu di antrean.
 */
export type PendingCatalogState = {
  pendingSaleItems: PendingStockItem[];
  pendingStockDeltas: PendingStockDelta[];
  pendingProductUpserts: Set<string>;
  pendingProductDeletes: Set<string>;
  pendingSupplierUpserts: Set<string>;
  pendingSupplierDeletes: Set<string>;
  pendingUnitUpserts: Set<string>;
  pendingUnitDeletes: Set<string>;
  pendingCategoryUpserts: Set<string>;
  pendingCategoryDeletes: Set<string>;
  pendingModifierGroupUpserts: Set<string>;
  /** Grup dengan upsert khusus urutan yang belum terkirim: id → sort_order lokal. */
  pendingModifierGroupOrders: Map<string, number>;
  pendingModifierGroupDeletes: Set<string>;
  /**
   * Anggota grup pilihan yang masih menunggu di antrean (id grup → id produk
   * lokal), supaya tarik data sebelum push tidak membatalkan tempel/lepas grup.
   */
  pendingModifierMembership: Map<string, Set<string>>;
};

export type ApplyPullOptions = {
  /** true hanya bila respons tarik sudah lengkap sampai halaman terakhir. */
  fullSnapshot?: boolean;
};

export function emptyPendingCatalogState(): PendingCatalogState {
  return {
    pendingSaleItems: [],
    pendingStockDeltas: [],
    pendingProductUpserts: new Set(),
    pendingProductDeletes: new Set(),
    pendingSupplierUpserts: new Set(),
    pendingSupplierDeletes: new Set(),
    pendingUnitUpserts: new Set(),
    pendingUnitDeletes: new Set(),
    pendingCategoryUpserts: new Set(),
    pendingCategoryDeletes: new Set(),
    pendingModifierGroupUpserts: new Set(),
    pendingModifierGroupOrders: new Map(),
    pendingModifierGroupDeletes: new Set(),
    pendingModifierMembership: new Map(),
  };
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function sanitizeLinks(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  const links: Record<string, string> = {};
  for (const [key, linked] of Object.entries(value as Record<string, unknown>)) {
    if (typeof linked === "string" && isUuid(linked)) {
      links[key] = linked;
    }
  }
  return links;
}

function readCatalogMap(): CatalogMap {
  const stored = readStorage<Partial<StoredCatalogMap> | null>(CATALOG_MAP_STORAGE_KEY, null);
  if (!stored || stored.version !== 1) {
    return { links: {}, unitLinks: {}, supplierLinks: {}, categoryLinks: {} };
  }

  return {
    links: sanitizeLinks(stored.links),
    unitLinks: sanitizeLinks(stored.unitLinks),
    supplierLinks: sanitizeLinks(stored.supplierLinks),
    categoryLinks: sanitizeLinks(stored.categoryLinks),
  };
}

function writeCatalogMap(map: CatalogMap): void {
  const payload: StoredCatalogMap = {
    version: 1,
    links: map.links,
    unitLinks: map.unitLinks,
    supplierLinks: map.supplierLinks,
    categoryLinks: map.categoryLinks,
  };
  writeStorage(CATALOG_MAP_STORAGE_KEY, payload);
}

function hasPending(set: Set<string>, ...ids: Array<string | null | undefined>): boolean {
  return ids.some((id) => typeof id === "string" && id !== "" && set.has(id));
}

function findReverse(links: Record<string, string>, backendId: string): string | undefined {
  for (const [frontendId, linkedBackendId] of Object.entries(links)) {
    if (linkedBackendId === backendId) return frontendId;
  }
  return undefined;
}

/** Petakan id produk frontend (mis. prd-001) ke id produk backend (UUID). */
export function resolveBackendProductId(frontendProductId: string): string {
  if (!frontendProductId) return frontendProductId;
  const map = readCatalogMap();
  if (map.links[frontendProductId]) return map.links[frontendProductId];
  const derived = isUuid(frontendProductId)
    ? frontendProductId
    : stableUuidFromString(`product:${frontendProductId}`);
  map.links[frontendProductId] = derived;
  writeCatalogMap(map);
  return derived;
}

/** Petakan id produk backend (UUID) kembali ke id produk lokal/frontend. */
export function resolveFrontendProductId(backendProductId: string): string {
  const map = readCatalogMap();
  return findReverse(map.links, backendProductId) ?? backendProductId;
}

/** Petakan id/singkatan satuan lokal ke id satuan backend (UUID). */
export function resolveBackendUnitId(unitRef: string): string {
  if (!unitRef) return unitRef;
  const map = readCatalogMap();
  if (map.unitLinks[unitRef]) return map.unitLinks[unitRef];

  const units = loadUnits();
  const unit =
    units.find((item) => item.id === unitRef) ??
    units.find((item) => item.abbreviation.toLowerCase() === unitRef.toLowerCase());
  const localId = unit?.id ?? unitRef;
  if (map.unitLinks[localId]) return map.unitLinks[localId];

  const derived = isUuid(localId) ? localId : stableUuidFromString(`unit:${localId}`);
  map.unitLinks[localId] = derived;
  writeCatalogMap(map);
  return derived;
}

/** Petakan id satuan backend (UUID) ke id satuan frontend; fallback ke singkatan lokal. */
export function resolveFrontendUnitId(
  backendUnitId: string | null | undefined,
  abbreviation?: string | null,
): string | null {
  if (!backendUnitId) {
    if (!abbreviation) return null;
    const local = loadUnits().find(
      (item) => item.abbreviation.toLowerCase() === abbreviation.toLowerCase(),
    );
    return local?.id ?? null;
  }

  const map = readCatalogMap();
  const mapped = findReverse(map.unitLinks, backendUnitId);
  if (mapped) return mapped;

  const units = loadUnits();
  if (units.some((item) => item.id === backendUnitId)) return backendUnitId;
  if (abbreviation) {
    const local = units.find(
      (item) => item.abbreviation.toLowerCase() === abbreviation.toLowerCase(),
    );
    if (local) return local.id;
  }
  return backendUnitId;
}

/** Petakan id supplier lokal ke id supplier backend (UUID). */
export function resolveBackendSupplierId(supplierRef: string): string {
  if (!supplierRef) return supplierRef;
  const map = readCatalogMap();
  if (map.supplierLinks[supplierRef]) return map.supplierLinks[supplierRef];

  const suppliers = loadSuppliers();
  const supplier = suppliers.find((item) => item.id === supplierRef);
  const localId = supplier?.id ?? supplierRef;
  if (map.supplierLinks[localId]) return map.supplierLinks[localId];

  const derived = isUuid(localId) ? localId : stableUuidFromString(`supplier:${localId}`);
  map.supplierLinks[localId] = derived;
  writeCatalogMap(map);
  return derived;
}

/** Petakan id supplier backend (UUID) ke id supplier frontend; fallback ke nama lokal. */
export function resolveFrontendSupplierId(
  backendSupplierId: string | null | undefined,
  name?: string | null,
): string | null {
  if (!backendSupplierId) return null;

  const map = readCatalogMap();
  const mapped = findReverse(map.supplierLinks, backendSupplierId);
  if (mapped) return mapped;

  const suppliers = loadSuppliers();
  if (suppliers.some((item) => item.id === backendSupplierId)) return backendSupplierId;
  if (name) {
    const local = suppliers.find(
      (item) => item.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    if (local) return local.id;
  }
  return backendSupplierId;
}

/**
 * Urutan grup pilihan produk dari server, lalu disesuaikan dengan perubahan
 * grup yang belum terkirim (tempel/lepas produk, hapus grup).
 */
function modifierGroupIdsFromApi(
  api: ApiProduct,
  meta: InventoryProduct | undefined,
  frontendId: string,
  state: PendingCatalogState,
): string[] | undefined {
  const base = Array.isArray(api.modifier_group_ids)
    ? api.modifier_group_ids.filter((id): id is string => typeof id === "string")
    : meta?.modifierGroupIds;
  if (
    state.pendingModifierGroupDeletes.size === 0 &&
    state.pendingModifierMembership.size === 0
  ) {
    return base;
  }

  let ids = (base ?? []).filter((id) => !state.pendingModifierGroupDeletes.has(id));
  for (const [groupId, members] of state.pendingModifierMembership) {
    const attached = members.has(frontendId);
    if (attached && !ids.includes(groupId)) ids = [...ids, groupId];
    if (!attached) ids = ids.filter((id) => id !== groupId);
  }
  return base === undefined && ids.length === 0 ? undefined : ids;
}

const DEFAULT_TINT = "from-slate-100 to-slate-50 dark:from-slate-500/15 dark:to-slate-500/5";

/**
 * Id kategori lama berupa teks (mis. "minuman") dari versi sebelum kategori
 * disimpan di server. "lainnya"/"all" dulu berarti tanpa kategori.
 */
export function isLegacyCategoryRef(value: string | null | undefined): value is string {
  if (typeof value !== "string") return false;
  const ref = value.trim();
  return ref !== "" && !isUuid(ref) && ref !== "all" && ref !== "lainnya";
}

/** Petakan id kategori lokal ke id kategori backend (UUID). */
export function resolveBackendCategoryId(categoryRef: string): string {
  if (!categoryRef) return categoryRef;
  const map = readCatalogMap();
  if (map.categoryLinks[categoryRef]) return map.categoryLinks[categoryRef];

  const derived = isUuid(categoryRef)
    ? categoryRef
    : stableUuidFromString(`category:${categoryRef}`);
  map.categoryLinks[categoryRef] = derived;
  writeCatalogMap(map);
  return derived;
}

/** Petakan id kategori backend (UUID) ke id kategori lokal; fallback ke nama. */
export function resolveFrontendCategoryId(
  backendCategoryId: string,
  name?: string | null,
): string {
  const map = readCatalogMap();
  const mapped = findReverse(map.categoryLinks, backendCategoryId);
  if (mapped) return mapped;

  const categories = loadCategories();
  if (categories.some((item) => item.id === backendCategoryId)) return backendCategoryId;
  if (name) {
    const local = categories.find(
      (item) => normalizeCategoryName(item.name) === normalizeCategoryName(name),
    );
    if (local) return local.id;
  }
  return backendCategoryId;
}

/**
 * categoryId lokal untuk produk dari server. Kategori yang sedang menunggu
 * dihapus dianggap kosong; id teks lama dipertahankan sampai sempat dipindah
 * ke kategori toko (lihat category-upgrade.ts).
 */
function categoryIdFromApi(
  api: ApiProduct,
  meta: InventoryProduct | undefined,
  state: PendingCatalogState,
  keepLegacy: boolean,
): string {
  if (api.category_id) {
    const localId = resolveFrontendCategoryId(api.category_id, api.category_name);
    return hasPending(state.pendingCategoryDeletes, localId, api.category_id) ? "" : localId;
  }

  const legacyText = typeof api.category === "string" ? api.category.trim() : "";
  if (isLegacyCategoryRef(legacyText)) return legacyText;

  if (keepLegacy && isLegacyCategoryRef(meta?.categoryId)) return meta.categoryId;
  return "";
}

export function applyPulledCategories(
  apiCategories: ApiCategory[],
  state: PendingCatalogState,
  options: ApplyPullOptions = {},
): CategoryOption[] {
  const existing = loadCategories();
  const map = readCatalogMap();
  const nextLinks: Record<string, string> = { ...map.categoryLinks };

  const existingById = new Map(existing.map((category) => [category.id, category]));
  const existingByName = new Map(
    existing.map((category) => [normalizeCategoryName(category.name), category]),
  );

  const output: CategoryOption[] = [];
  const outputIds = new Set<string>();
  const seenLocalIds = new Set<string>();

  for (const api of apiCategories) {
    if (!api || typeof api.id !== "string") continue;
    const reverse = findReverse(map.categoryLinks, api.id);
    const matched =
      (reverse ? existingById.get(reverse) : undefined) ??
      existingById.get(api.id) ??
      existingByName.get(normalizeCategoryName(api.name));
    const localId = reverse ?? matched?.id ?? api.id;

    if (hasPending(state.pendingCategoryDeletes, localId, api.id)) {
      seenLocalIds.add(localId);
      continue;
    }

    if (hasPending(state.pendingCategoryUpserts, localId, api.id)) {
      const local = existingById.get(localId) ?? matched;
      if (local) {
        nextLinks[local.id] = api.id;
        seenLocalIds.add(local.id);
      }
      continue;
    }

    nextLinks[localId] = api.id;
    seenLocalIds.add(localId);
    if (!outputIds.has(localId)) {
      outputIds.add(localId);
      output.push({
        id: localId,
        name: api.name,
        sortOrder: Number(api.sort_order) || 0,
      });
    }
  }

  for (const local of existing) {
    if (hasPending(state.pendingCategoryUpserts, local.id)) {
      if (!outputIds.has(local.id)) {
        outputIds.add(local.id);
        output.push(local);
      }
      continue;
    }
    if (seenLocalIds.has(local.id)) continue;
    if (hasPending(state.pendingCategoryDeletes, local.id)) continue;
    if (options.fullSnapshot) continue;
    if (!outputIds.has(local.id)) {
      outputIds.add(local.id);
      output.push(local);
    }
  }

  map.categoryLinks = nextLinks;
  writeCatalogMap(map);
  saveCategories(output);
  return loadCategories();
}

export function applyPulledUnits(
  apiUnits: ApiUnit[],
  state: PendingCatalogState,
  options: ApplyPullOptions = {},
): UnitOption[] {
  const existing = loadUnits();
  const map = readCatalogMap();
  const nextLinks: Record<string, string> = { ...map.unitLinks };

  const existingById = new Map(existing.map((unit) => [unit.id, unit]));
  const existingByAbbr = new Map(
    existing.map((unit) => [unit.abbreviation.trim().toLowerCase(), unit]),
  );

  const output: UnitOption[] = [];
  const outputIds = new Set<string>();
  const seenLocalIds = new Set<string>();

  const protectedUpserts = new Set(
    existing
      .filter((unit) => hasPending(state.pendingUnitUpserts, unit.id))
      .map((unit) => unit.id),
  );

  for (const api of apiUnits) {
    const reverse = findReverse(map.unitLinks, api.id);
    const matched =
      (reverse ? existingById.get(reverse) : undefined) ??
      existingById.get(api.id) ??
      existingByAbbr.get(api.abbreviation.trim().toLowerCase());
    const localId = reverse ?? matched?.id ?? api.id;

    if (hasPending(state.pendingUnitDeletes, localId, api.id)) {
      seenLocalIds.add(localId);
      continue;
    }

    if (protectedUpserts.has(localId) || hasPending(state.pendingUnitUpserts, localId, api.id)) {
      const local = existingById.get(localId) ?? matched;
      if (local) {
        nextLinks[local.id] = api.id;
        seenLocalIds.add(local.id);
      }
      continue;
    }

    nextLinks[localId] = api.id;
    seenLocalIds.add(localId);
    if (!outputIds.has(localId)) {
      outputIds.add(localId);
      output.push({
        id: localId,
        name: api.name,
        abbreviation: api.abbreviation,
        isDefault: Boolean(api.is_default),
      });
    }
  }

  for (const local of existing) {
    if (protectedUpserts.has(local.id) || hasPending(state.pendingUnitUpserts, local.id)) {
      if (!outputIds.has(local.id)) {
        outputIds.add(local.id);
        output.push(local);
      }
      continue;
    }
    if (seenLocalIds.has(local.id)) continue;
    if (hasPending(state.pendingUnitDeletes, local.id)) continue;
    if (options.fullSnapshot) continue;
    if (!outputIds.has(local.id)) {
      outputIds.add(local.id);
      output.push(local);
    }
  }

  map.unitLinks = nextLinks;
  writeCatalogMap(map);
  saveUnits(output);
  return output;
}

export function applyPulledSuppliers(
  apiSuppliers: ApiSupplier[],
  state: PendingCatalogState,
  options: ApplyPullOptions = {},
): Supplier[] {
  const existing = loadSuppliers();
  const map = readCatalogMap();
  const nextLinks: Record<string, string> = { ...map.supplierLinks };

  const existingById = new Map(existing.map((supplier) => [supplier.id, supplier]));
  const existingByName = new Map(
    existing.map((supplier) => [supplier.name.trim().toLowerCase(), supplier]),
  );

  const output: Supplier[] = [];
  const outputIds = new Set<string>();
  const seenLocalIds = new Set<string>();

  const protectedUpserts = new Set(
    existing
      .filter((supplier) => hasPending(state.pendingSupplierUpserts, supplier.id))
      .map((supplier) => supplier.id),
  );

  for (const api of apiSuppliers) {
    if (!api || typeof api.id !== "string") continue;
    const reverse = findReverse(map.supplierLinks, api.id);
    const matched =
      (reverse ? existingById.get(reverse) : undefined) ??
      existingById.get(api.id) ??
      existingByName.get(api.name.trim().toLowerCase());
    const localId = reverse ?? matched?.id ?? api.id;

    if (hasPending(state.pendingSupplierDeletes, localId, api.id)) {
      seenLocalIds.add(localId);
      continue;
    }

    if (protectedUpserts.has(localId) || hasPending(state.pendingSupplierUpserts, localId, api.id)) {
      const local = existingById.get(localId) ?? matched;
      if (local) {
        nextLinks[local.id] = api.id;
        seenLocalIds.add(local.id);
      }
      continue;
    }

    if (api.deleted_at) {
      seenLocalIds.add(localId);
      continue;
    }

    nextLinks[localId] = api.id;
    seenLocalIds.add(localId);
    if (!outputIds.has(localId)) {
      outputIds.add(localId);
      output.push({
        id: localId,
        name: api.name,
        contact: api.contact ?? "",
        notes: api.notes ?? "",
        isDefault: Boolean(api.is_default),
      });
    }
  }

  for (const local of existing) {
    if (protectedUpserts.has(local.id) || hasPending(state.pendingSupplierUpserts, local.id)) {
      if (!outputIds.has(local.id)) {
        outputIds.add(local.id);
        output.push(local);
      }
      continue;
    }
    if (seenLocalIds.has(local.id)) continue;
    if (hasPending(state.pendingSupplierDeletes, local.id)) continue;
    if (options.fullSnapshot) continue;
    if (!outputIds.has(local.id)) {
      outputIds.add(local.id);
      output.push(local);
    }
  }

  map.supplierLinks = nextLinks;
  writeCatalogMap(map);
  saveSuppliers(output);
  return output;
}

/**
 * Ubah katalog produk dari backend menjadi cache inventory frontend.
 * - Mempertahankan id lokal yang sudah dikenal (berdasarkan peta id / SKU / barcode / nama)
 *   supaya keranjang & open bill lama tetap valid, dan mencatat pemetaan id ke backend.
 * - Stok server dianggap kebenaran, lalu disesuaikan dengan transaksi & pergerakan stok
 *   lokal yang masih menunggu agar perubahan yang belum terkirim tidak hilang.
 * - Field yang belum tampil di UI tidak dikarang; nilai diambil dari resource backend.
 */
export function applyPulledCatalog(
  apiProducts: ApiProduct[],
  state: PendingCatalogState,
  options: ApplyPullOptions = {},
): InventoryProduct[] {
  const existingProducts = loadInventoryProducts();
  const map = readCatalogMap();
  const oldLinks = map.links;
  const nextLinks: Record<string, string> = { ...oldLinks };
  const units = loadUnits();
  const suppliers = loadSuppliers();
  const keepLegacyCategories = !isLegacyCategoryUpgradeDone();

  const existingById = new Map(existingProducts.map((product) => [product.id, product]));
  const existingByBarcode = new Map<string, InventoryProduct>();
  const existingBySku = new Map<string, InventoryProduct>();
  const existingByName = new Map<string, InventoryProduct>();
  for (const product of existingProducts) {
    if (product.barcode) existingByBarcode.set(product.barcode, product);
    if (product.sku) existingBySku.set(product.sku, product);
    existingByName.set(product.name.toLowerCase(), product);
  }

  const protectedUpserts = new Set(
    existingProducts
      .filter((product) => hasPending(state.pendingProductUpserts, product.id))
      .map((product) => product.id),
  );

  const matchesProduct = (
    ref: string,
    apiId: string,
    frontendId: string,
    matchedId?: string,
  ): boolean =>
    ref === apiId ||
    ref === frontendId ||
    (matchedId !== undefined && ref === matchedId) ||
    oldLinks[ref] === apiId ||
    nextLinks[ref] === apiId;

  const output: InventoryProduct[] = [];
  const outputIds = new Set<string>();
  const seenLocalIds = new Set<string>();

  for (const api of apiProducts) {
    if (!api || typeof api.id !== "string") continue;

    const reverse = findReverse(oldLinks, api.id);
    const matched =
      (reverse ? existingById.get(reverse) : undefined) ??
      (api.barcode ? existingByBarcode.get(api.barcode) : undefined) ??
      (api.sku ? existingBySku.get(api.sku) : undefined) ??
      existingByName.get(api.name.toLowerCase()) ??
      existingById.get(api.id);
    const frontendId = reverse ?? matched?.id ?? api.id;

    if (hasPending(state.pendingProductDeletes, frontendId, api.id, matched?.id)) {
      seenLocalIds.add(frontendId);
      continue;
    }

    if (
      protectedUpserts.has(frontendId) ||
      hasPending(state.pendingProductUpserts, frontendId, api.id, matched?.id)
    ) {
      const local = existingById.get(frontendId) ?? matched;
      if (local) {
        nextLinks[local.id] = api.id;
        seenLocalIds.add(local.id);
      }
      continue;
    }

    if (api.deleted_at) {
      seenLocalIds.add(frontendId);
      continue;
    }

    const meta = existingById.get(frontendId) ?? matched;
    nextLinks[frontendId] = api.id;
    seenLocalIds.add(frontendId);

    if (outputIds.has(frontendId)) continue;

    const pendingQty = state.pendingSaleItems.reduce((sum, item) => {
      return matchesProduct(item.productId, api.id, frontendId, matched?.id)
        ? sum + item.qty
        : sum;
    }, 0);

    const pendingDelta = state.pendingStockDeltas.reduce((sum, item) => {
      return matchesProduct(item.productId, api.id, frontendId, matched?.id)
        ? sum + item.delta
        : sum;
    }, 0);

    const unitId = resolveFrontendUnitId(api.unit_id, api.unit_abbreviation);
    const localUnit = unitId ? units.find((unit) => unit.id === unitId) : undefined;
    const unitAbbreviation =
      api.unit_abbreviation ??
      localUnit?.abbreviation ??
      (unitId ? units.find((item) => item.abbreviation.toLowerCase() === unitId.toLowerCase())?.abbreviation : undefined) ??
      meta?.unit ??
      "";

    const supplierId = api.supplier_id
      ? resolveFrontendSupplierId(api.supplier_id, api.supplier_name)
      : null;
    const supplierName =
      api.supplier_name ??
      (supplierId ? suppliers.find((supplier) => supplier.id === supplierId)?.name : null) ??
      null;

    const serverStock = Math.max(0, Number(api.stock) || 0);
    const stock = Math.max(0, Math.round((serverStock + pendingDelta - pendingQty) * 1000) / 1000);

    outputIds.add(frontendId);
    output.push({
      id: frontendId,
      name: api.name,
      sku: api.sku ?? meta?.sku ?? "",
      barcode: api.barcode ?? meta?.barcode ?? "",
      price: Math.max(0, Math.round(Number(api.price) || 0)),
      stock,
      unit: unitAbbreviation,
      unitId: unitId ?? null,
      categoryId: categoryIdFromApi(api, meta, state, keepLegacyCategories),
      emoji: meta?.emoji ?? "📦",
      tint: meta?.tint ?? DEFAULT_TINT,
      costPrice: Math.max(0, Math.round(Number(api.cost_price ?? 0) || 0)),
      minStock: Math.max(0, Math.round(Number(api.min_stock) || 0)),
      isActive: api.is_active !== false,
      supplierId,
      supplierName,
      sold30d: meta?.sold30d ?? 0,
      // null dari server berarti foto sudah dihapus; jangan pertahankan URL lama.
      imageUrl: api.image_url === undefined ? meta?.imageUrl : (api.image_url ?? undefined),
      modifierGroupIds: modifierGroupIdsFromApi(api, meta, frontendId, state),
    });
  }

  for (const local of existingProducts) {
    if (protectedUpserts.has(local.id) || hasPending(state.pendingProductUpserts, local.id)) {
      if (!outputIds.has(local.id)) {
        outputIds.add(local.id);
        output.push(local);
      }
      continue;
    }
    if (seenLocalIds.has(local.id)) continue;
    if (hasPending(state.pendingProductDeletes, local.id)) continue;
    if (options.fullSnapshot) continue;
    if (!outputIds.has(local.id)) {
      outputIds.add(local.id);
      output.push(local);
    }
  }

  map.links = nextLinks;
  writeCatalogMap(map);
  saveInventoryProducts(output);
  return output;
}

import { sampleCategories, sortCategories, type CategoryOption } from "../data/categories";
import { readStorage, resolveStorageKey, usesSampleCatalogFallback, writeStorage } from "./storage";
import { stableUuidFromString } from "./uuid";

export const CATEGORY_STORAGE_KEY = "kasirpro:categories:v1";
export const CATEGORIES_CHANGED_EVENT = "kasirpro:categories-changed";

type StoredCategories = {
  version: 1;
  categories: CategoryOption[];
  /**
   * true setelah produk lama (id kategori teks seperti "minuman") dipindah ke
   * kategori toko, atau sudah dipastikan tidak perlu dipindah.
   */
  legacyUpgraded?: boolean;
  /**
   * false bila tarik data terakhir menunjukkan server belum menjalankan migrasi
   * kategori. Selama itu perubahan kategori menunggu di antrean.
   */
  serverReady?: boolean;
};

export function createCategoryId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return stableUuidFromString(`category:${Date.now()}-${Math.random()}`);
}

function readStored(): Partial<StoredCategories> | null {
  const stored = readStorage<Partial<StoredCategories> | null>(CATEGORY_STORAGE_KEY, null);
  return stored && stored.version === 1 ? stored : null;
}

export function loadCategories(): CategoryOption[] {
  const stored = readStored();

  if (!stored || !Array.isArray(stored.categories)) {
    return usesSampleCatalogFallback() ? sampleCategories : [];
  }

  return sortCategories(
    stored.categories
      .filter(
        (category) =>
          category !== null &&
          typeof category === "object" &&
          typeof category.id === "string" &&
          typeof category.name === "string",
      )
      .map((category) => ({
        id: category.id,
        name: category.name,
        sortOrder: Number.isFinite(Number(category.sortOrder)) ? Number(category.sortOrder) : 0,
      })),
  );
}

export function isLegacyCategoryUpgradeDone(): boolean {
  return readStored()?.legacyUpgraded === true;
}

function notifyCategoriesChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CATEGORIES_CHANGED_EVENT));
}

export function isCategoryServerReady(): boolean {
  return readStored()?.serverReady !== false;
}

export function saveCategories(
  categories: CategoryOption[],
  options: { legacyUpgraded?: boolean; serverReady?: boolean } = {},
): void {
  const stored = readStored();
  const payload: StoredCategories = {
    version: 1,
    categories: sortCategories(categories),
    legacyUpgraded: options.legacyUpgraded ?? stored?.legacyUpgraded === true,
    serverReady: options.serverReady ?? stored?.serverReady,
  };
  writeStorage(CATEGORY_STORAGE_KEY, payload);
  notifyCategoriesChanged();
}

/** Tandai pemindahan kategori lama selesai/tidak diperlukan untuk toko ini. */
export function markLegacyCategoryUpgradeDone(): void {
  if (isLegacyCategoryUpgradeDone()) return;
  saveCategories(loadCategories(), { legacyUpgraded: true });
}

/** Catat apakah server sudah mendukung kategori, tanpa mengubah daftar kategori. */
export function setCategoryServerReady(ready: boolean): void {
  if (readStored()?.serverReady === ready) return;
  saveCategories(loadCategories(), { serverReady: ready });
}

export function subscribeCategories(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocal = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === resolveStorageKey(CATEGORY_STORAGE_KEY)) listener();
  };

  window.addEventListener(CATEGORIES_CHANGED_EVENT, handleLocal);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(CATEGORIES_CHANGED_EVENT, handleLocal);
    window.removeEventListener("storage", handleStorage);
  };
}

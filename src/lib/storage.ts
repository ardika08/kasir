import { getAuthStoreId } from "./auth-session";

export const STORE_DATA_PREFIX = "kasirpro:store:";

const SAMPLE_STORE_ID = "a0000000-0000-4000-8000-000000000000";

/**
 * Data contoh (produk, satuan, supplier) hanya boleh muncul sebagai fallback
 * untuk toko contoh atau sebelum ada sesi. Toko baru tidak boleh melihat data contoh.
 */
export function usesSampleCatalogFallback(): boolean {
  const storeId = getAuthStoreId();
  return storeId === null || storeId === SAMPLE_STORE_ID;
}

const GLOBAL_KEYS = new Set([
  "kasirpro:auth:v1",
  "kasirpro:reauth:v1",
  "kasirpro:device-disabled:v1",
  "kasirpro:device-id:v1",
  "kasirpro:devices:v1",
  "kasirpro:theme",
  "kasirpro:active-role:v1",
]);

/**
 * Semua data toko (keranjang, antrean sync, open bill, katalog lokal, cache)
 * disimpan dengan namespace store agar akun toko lain di perangkat yang sama
 * tidak bisa melihat atau mengirim data toko sebelumnya.
 */
export function resolveStorageKey(key: string): string {
  if (GLOBAL_KEYS.has(key) || key.startsWith(STORE_DATA_PREFIX)) return key;
  const storeId = getAuthStoreId();
  if (!storeId) return key;
  return `${STORE_DATA_PREFIX}${storeId}:${key}`;
}

export function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;

  try {
    const raw = window.localStorage.getItem(resolveStorageKey(key));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;

  try {
    window.localStorage.setItem(resolveStorageKey(key), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key: string): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(resolveStorageKey(key));
  } catch {
    // Penyimpanan bisa diblokir (mode privat penuh) - abaikan agar UI tetap jalan.
  }
}

/**
 * Pindahkan data localStorage versi lama (sebelum login) ke namespace toko
 * contoh saat pertama kali masuk, tanpa membuang data. Override peran lama
 * selalu dibersihkan karena peran kini berasal dari server.
 */
export function migrateLegacyStorage(storeId: string | null | undefined): void {
  if (typeof window === "undefined" || !storeId) return;

  try {
    window.localStorage.removeItem("kasirpro:active-role:v1");
  } catch {
    // abaikan
  }

  if (storeId !== SAMPLE_STORE_ID) return;

  try {
    const legacyKeys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index++) {
      const key = window.localStorage.key(index);
      if (
        key &&
        key.startsWith("kasirpro:") &&
        !key.startsWith(STORE_DATA_PREFIX) &&
        !GLOBAL_KEYS.has(key)
      ) {
        legacyKeys.push(key);
      }
    }

    for (const legacyKey of legacyKeys) {
      const raw = window.localStorage.getItem(legacyKey);
      if (raw === null) continue;
      const namespacedKey = `${STORE_DATA_PREFIX}${storeId}:${legacyKey}`;
      if (window.localStorage.getItem(namespacedKey) === null) {
        window.localStorage.setItem(namespacedKey, raw);
      }
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // abaikan
  }
}

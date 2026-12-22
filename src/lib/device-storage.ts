export const DEVICES_STORAGE_KEY = "kasirpro:devices:v1";

/**
 * Data contoh perangkat lama hanya tersimpan lokal dan tidak pernah dikirim
 * ke server. Setelah tersambung, bersihkan agar tidak membingungkan.
 */
export function clearLegacyDeviceStorage(storeId?: string | null): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(DEVICES_STORAGE_KEY);
    if (storeId) {
      window.localStorage.removeItem(`kasirpro:store:${storeId}:${DEVICES_STORAGE_KEY}`);
    }
  } catch {
    // abaikan
  }
}

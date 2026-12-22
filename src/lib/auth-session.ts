import type { UserRole, UserStatus } from "../data/users";

export const AUTH_SESSION_KEY = "kasirpro:auth:v1";
const REAUTH_KEY = "kasirpro:reauth:v1";
const DEVICE_DISABLED_KEY = "kasirpro:device-disabled:v1";

const AUTH_EVENT = "kasirpro:auth-changed";
const REVALIDATED_EVENT = "kasirpro:session-revalidated";

export type AuthUser = {
  id: number;
  store_id: string | null;
  name: string;
  email: string;
  email_verified?: boolean;
  email_verified_at?: string | null;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  last_active_at: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type AuthStore = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  logo_url?: string | null;
  plan?: string | null;
  receipt_width?: string | null;
  timezone?: string | null;
  catalog_slug?: string | null;
  catalog_whatsapp_number?: string | null;
  catalog_active?: boolean;
};

export type AuthSession = {
  token: string;
  user: AuthUser;
  store: AuthStore;
  savedAt: string;
};

const validRoles: UserRole[] = ["owner", "admin", "cashier", "warehouse"];

let cached: AuthSession | null | undefined;

function emitAuthChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_EVENT));
}

function isSessionLike(value: unknown): value is AuthSession {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<AuthSession>;
  if (!record.user || !record.store) return false;
  return (
    typeof record.token === "string" &&
    record.token !== "" &&
    typeof record.user.id === "number" &&
    typeof record.user.name === "string" &&
    typeof record.user.email === "string" &&
    typeof record.user.store_id === "string" &&
    validRoles.includes(record.user.role as UserRole) &&
    typeof record.store.id === "string" &&
    typeof record.store.name === "string"
  );
}

/** savedAt hanya metadata; jangan biarkan format lama/asing (angka, kosong) merusak sesi. */
function normalizeSavedAt(session: AuthSession): AuthSession {
  const raw: unknown = session.savedAt;
  if (typeof raw === "string" && raw !== "" && !Number.isNaN(Date.parse(raw))) return session;
  const fromNumber = typeof raw === "number" && Number.isFinite(raw) ? new Date(raw) : null;
  const savedAt =
    fromNumber && !Number.isNaN(fromNumber.getTime())
      ? fromNumber.toISOString()
      : new Date().toISOString();
  return { ...session, savedAt };
}

export function loadAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  if (cached !== undefined) return cached;

  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) {
      cached = null;
      return cached;
    }
    const parsed: unknown = JSON.parse(raw);
    cached = isSessionLike(parsed) ? normalizeSavedAt(parsed) : null;
  } catch {
    cached = null;
  }

  return cached;
}

export function saveAuthSession(session: AuthSession): void {
  cached = session;
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Penyimpanan bisa diblokir; sesi tetap hidup di memori.
  }
  emitAuthChanged();
}

export function clearAuthSession(): void {
  cached = null;
  clearReauthFlag(false);
  clearDeviceDisabledFlag();
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // abaikan
  }
  emitAuthChanged();
}

export function getAuthToken(): string | null {
  return loadAuthSession()?.token ?? null;
}

export function getAuthStoreId(): string | null {
  return loadAuthSession()?.store.id ?? loadAuthSession()?.user.store_id ?? null;
}

export function isReauthRequired(): boolean {
  if (typeof window === "undefined") return false;

  try {
    return window.localStorage.getItem(REAUTH_KEY) === "1";
  } catch {
    return false;
  }
}

export function setReauthRequired(required: boolean): void {
  if (typeof window === "undefined") return;

  try {
    if (required) {
      window.localStorage.setItem(REAUTH_KEY, "1");
    } else {
      window.localStorage.removeItem(REAUTH_KEY);
    }
  } catch {
    // abaikan
  }
  emitAuthChanged();
}

function clearReauthFlag(emit: boolean): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(REAUTH_KEY);
  } catch {
    // abaikan
  }
  if (emit) emitAuthChanged();
}

export function isDeviceDisabled(): boolean {
  if (typeof window === "undefined") return false;

  try {
    return window.localStorage.getItem(DEVICE_DISABLED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Perangkat dinonaktifkan pemilik (server membalas 423 device_disabled).
 * Data lokal, keranjang, open bill, dan antrean tidak dihapus.
 */
export function setDeviceDisabled(disabled: boolean): void {
  if (typeof window === "undefined") return;

  try {
    if (disabled) {
      window.localStorage.setItem(DEVICE_DISABLED_KEY, "1");
    } else {
      window.localStorage.removeItem(DEVICE_DISABLED_KEY);
    }
  } catch {
    // abaikan
  }
  emitAuthChanged();
}

function clearDeviceDisabledFlag(): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(DEVICE_DISABLED_KEY);
  } catch {
    // abaikan
  }
}

/**
 * Dipanggil saat API membalas 401 untuk permintaan terautentikasi.
 * Token tidak dihapus agar antrean offline dan data lokal tetap utuh;
 * aplikasi menandai "Perlu masuk lagi" dan menghentikan sinkronisasi.
 */
export function markSessionExpired(): void {
  setReauthRequired(true);
}

/**
 * Dipanggil saat server membalas sukses (2xx) untuk permintaan terautentikasi.
 * Bila token yang dipakai masih token sesi aktif, berarti sesi terbukti valid:
 * hapus tanda "Perlu masuk lagi" yang basi (mis. dari 401 sementara).
 * Token dibandingkan persis agar balasan untuk token/akun lain tidak ikut
 * menghapus tanda milik sesi saat ini.
 */
export function confirmSessionValid(token: string | null): void {
  if (!token || token !== getAuthToken()) return;
  if (!isReauthRequired()) return;
  setReauthRequired(false);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(REVALIDATED_EVENT));
}

/** Didengar untuk melanjutkan sinkron saat sesi lama terbukti valid lagi (bukan login baru). */
export function subscribeSessionRevalidated(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(REVALIDATED_EVENT, listener);
  return () => window.removeEventListener(REVALIDATED_EVENT, listener);
}

export function subscribeAuth(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === AUTH_SESSION_KEY ||
      event.key === REAUTH_KEY ||
      event.key === DEVICE_DISABLED_KEY
    ) {
      cached = undefined;
      listener();
    }
  };

  window.addEventListener(AUTH_EVENT, listener);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(AUTH_EVENT, listener);
    window.removeEventListener("storage", handleStorage);
  };
}

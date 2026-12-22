import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { mockUsers, type StoreUser, type UserRole } from "../data/users";
import {
  clearAuthSession,
  isDeviceDisabled,
  isReauthRequired,
  loadAuthSession,
  saveAuthSession,
  setDeviceDisabled,
  setReauthRequired,
  subscribeAuth,
  type AuthSession,
  type AuthStore,
  type AuthUser,
} from "../lib/auth-session";
import {
  fetchMe,
  loginRequest,
  logoutRequest,
  registerRequest,
  type LoginResponse,
  type RegisterInput,
} from "../lib/api";
import { clearLegacyDeviceStorage } from "../lib/device-storage";
import { migrateLegacyStorage } from "../lib/storage";
import { resumeSyncAfterLogin, stopSyncEngineTimers } from "../lib/sync-engine";

type CurrentUserContextValue = {
  session: AuthSession | null;
  currentUser: StoreUser;
  role: UserRole;
  store: AuthStore | null;
  reauthRequired: boolean;
  deviceDisabled: boolean;
  login: (email: string, password: string) => Promise<AuthSession>;
  register: (input: RegisterInput) => Promise<AuthSession>;
  logout: () => Promise<void>;
  /** Kosongkan sesi lokal tanpa memanggil server (mis. setelah reset kata sandi). */
  clearLocalSession: () => void;
  /** Segarkan profil & toko dari server (mis. setelah verifikasi email). */
  refreshSession: () => Promise<void>;
  /** Perbarui data toko di sesi (mis. setelah pengaturan katalog disimpan). */
  updateStore: (patch: Partial<AuthStore>) => void;
};

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

function mapSessionUser(user: AuthUser, savedAt: string): StoreUser {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    role: user.role,
    status: user.status,
    joinedAt: user.created_at ?? savedAt,
    lastActiveAt: user.last_active_at ?? null,
    isCurrentUser: true,
  };
}

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => loadAuthSession());
  const [reauthRequired, setReauthState] = useState<boolean>(() => isReauthRequired());
  const [deviceDisabled, setDeviceDisabledState] = useState<boolean>(() => isDeviceDisabled());

  useEffect(() => {
    return subscribeAuth(() => {
      setSession(loadAuthSession());
      setReauthState(isReauthRequired());
      setDeviceDisabledState(isDeviceDisabled());
    });
  }, []);

  const refreshSession = useCallback(async () => {
    const current = loadAuthSession();
    if (!current || isReauthRequired() || isDeviceDisabled()) return;

    try {
      const response = await fetchMe();
      const latest = loadAuthSession();
      if (!latest || latest.token !== current.token) return;

      const next: AuthSession = {
        ...latest,
        user: response.data.user,
        store: response.data.store ?? latest.store,
        savedAt: new Date().toISOString(),
      };
      saveAuthSession(next);
    } catch {
      // Offline/jaringan: tetap pakai sesi tersimpan. 401 sudah ditandai apiRequest.
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    if (!reauthRequired && !deviceDisabled) void refreshSession();

    const handleOnline = () => {
      if (!isReauthRequired() && !isDeviceDisabled()) void refreshSession();
    };
    const handleFocus = () => {
      if (!isReauthRequired() && !isDeviceDisabled()) void refreshSession();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && !isReauthRequired() && !isDeviceDisabled()) {
        void refreshSession();
      }
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [session?.token, reauthRequired, deviceDisabled, refreshSession]);

  const establishSession = useCallback((response: LoginResponse, migrateLegacy: boolean) => {
    const { token, user, store } = response.data;
    const storeId = store?.id ?? user.store_id;

    if (migrateLegacy) migrateLegacyStorage(storeId);
    clearLegacyDeviceStorage(storeId);

    const next: AuthSession = {
      token,
      user,
      store,
      savedAt: new Date().toISOString(),
    };

    setReauthRequired(false);
    setDeviceDisabled(false);
    saveAuthSession(next);
    resumeSyncAfterLogin();
    return next;
  }, []);

  const login = useCallback(
    async (email: string, password: string) =>
      establishSession(await loginRequest(email, password), true),
    [establishSession],
  );

  const register = useCallback(
    async (input: RegisterInput) =>
      establishSession(await registerRequest(input), false),
    [establishSession],
  );

  const clearLocalSession = useCallback(() => {
    stopSyncEngineTimers();
    clearAuthSession();
  }, []);

  const logout = useCallback(async () => {
    try {
      if (loadAuthSession()?.token) {
        await logoutRequest();
      }
    } catch {
      // Tetap keluar lokal walau offline/token sudah kedaluwarsa; data toko tidak dihapus.
    }
    stopSyncEngineTimers();
    clearAuthSession();
  }, []);

  const updateStore = useCallback((patch: Partial<AuthStore>) => {
    const current = loadAuthSession();
    if (!current) return;

    saveAuthSession({
      ...current,
      store: { ...current.store, ...patch },
      savedAt: new Date().toISOString(),
    });
  }, []);

  const value = useMemo<CurrentUserContextValue>(() => {
    const currentUser = session
      ? mapSessionUser(session.user, session.savedAt)
      : mockUsers[0];

    return {
      session,
      currentUser,
      role: currentUser.role,
      store: session?.store ?? null,
      reauthRequired,
      deviceDisabled,
      login,
      register,
      logout,
      clearLocalSession,
      refreshSession,
      updateStore,
    };
  }, [
    session,
    reauthRequired,
    deviceDisabled,
    login,
    register,
    logout,
    clearLocalSession,
    refreshSession,
    updateStore,
  ]);

  return (
    <CurrentUserContext.Provider value={value}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser() {
  const context = useContext(CurrentUserContext);

  if (!context) {
    throw new Error("useCurrentUser harus dipakai di dalam CurrentUserProvider.");
  }

  return context;
}

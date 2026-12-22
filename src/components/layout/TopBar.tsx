import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Cloud,
  CloudUpload,
  LogOut,
  Moon,
  Sun,
  UserRound,
  WifiOff,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { roleLabels } from "../../data/users";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { getInitials } from "../../lib/format";
import { useOnlineStatus } from "../../lib/hooks";
import { todayLabel } from "../../data/mock";
import { loadSyncQueue } from "../../lib/sync-queue";
import { syncFailureLabels } from "../../lib/sync-errors";
import AccountDialog from "../account/AccountDialog";
import ConfirmDialog from "../ui/ConfirmDialog";
import TopBarStore from "./TopBarStore";
import SyncFailedDialog from "./SyncFailedDialog";

type TopBarProps = {
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

export default function TopBar({ theme, onToggleTheme }: TopBarProps) {
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const { pendingCount, failedCount, failedItems } = useSyncQueue();
  const failedLabel = syncFailureLabels(failedItems).join(" & ") || "data";
  const { currentUser, role, reauthRequired, logout } = useCurrentUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const [failedDialogOpen, setFailedDialogOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutCount, setLogoutCount] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const performLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutConfirmOpen(false);
    try {
      await logout();
      navigate("/masuk", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const handleLogoutClick = () => {
    setMenuOpen(false);
    const unsent = loadSyncQueue().length;
    if (unsent > 0) {
      setLogoutCount(unsent);
      setLogoutConfirmOpen(true);
      return;
    }
    void performLogout();
  };

  // Satu indikator sync yang jujur dan selalu berlabel. Di HP ia tampil di bawah
  // nama toko (menggantikan alamat), supaya nama toko tidak terpotong.
  const syncStatus = (className: string) =>
    reauthRequired ? (
      <span
        className={`${className} items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-warning`}
        title="Sesi akun berakhir. Masuk lagi untuk melanjutkan sinkronisasi."
      >
        <AlertTriangle className="size-4" aria-hidden />
        Perlu masuk lagi
      </span>
    ) : failedCount > 0 ? (
      <span className={`${className} items-center gap-2 whitespace-nowrap`}>
        <button
          type="button"
          onClick={() => setFailedDialogOpen(true)}
          aria-haspopup="dialog"
          title={`Lihat ${failedLabel} yang gagal terkirim dan pilih tindakan.`}
          className="-mx-1 inline-flex min-h-11 items-center gap-1.5 rounded-[6px] px-1 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft"
        >
          <AlertTriangle className="size-4" aria-hidden />
          <span className="tabular">{failedCount} gagal terkirim</span>
        </button>
        {online && pendingCount > 0 && (
          <span className="tabular text-[13px] font-medium text-brand">
            {pendingCount} belum terkirim
          </span>
        )}
      </span>
    ) : !online ? (
      <span
        className={`${className} items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-warning`}
        title="Aplikasi tetap berjalan tanpa internet. Perubahan transaksi, Open Bill, produk, satuan, supplier, dan stok dikirim otomatis saat online."
      >
        <WifiOff className="size-4" aria-hidden />
        Offline
        {pendingCount > 0 && <span className="tabular">· {pendingCount} menunggu</span>}
      </span>
    ) : pendingCount > 0 ? (
      <span
        className={`${className} items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-brand`}
        title="Perubahan transaksi, Open Bill, produk, satuan, supplier, dan stok dikirim ke cloud secara otomatis."
      >
        <CloudUpload className="size-4" aria-hidden />
        <span className="tabular">{pendingCount} belum terkirim</span>
      </span>
    ) : (
      <span
        className={`${className} items-center gap-1.5 whitespace-nowrap text-[14px] font-medium text-muted`}
        title="Semua perubahan sudah tersinkron."
      >
        <Cloud className="size-4 text-success" aria-hidden />
        Tersinkron
      </span>
    );

  return (
    <>
    <header className="sticky top-0 z-30 flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 py-1 md:px-6">
      <TopBarStore status={syncStatus("flex sm:hidden")} />

      <div className="flex items-center gap-1 sm:gap-2">
        <span className="mr-1 hidden text-[14px] font-medium text-muted xl:inline">
          {todayLabel}
        </span>

        {syncStatus("hidden sm:inline-flex")}

        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />

        <button
          type="button"
          onClick={onToggleTheme}
          className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          aria-label={theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
          title={theme === "dark" ? "Mode terang" : "Mode gelap"}
        >
          {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((current) => !current)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Menu pengguna ${currentUser.name}`}
            title={currentUser.name}
            className="grid size-11 place-items-center rounded-[6px] bg-brand text-[14px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
          >
            {getInitials(currentUser.name)}
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-[8px] border border-line bg-surface shadow-[0_16px_40px_-16px_rgb(0_0_0/0.3)]"
            >
              <div className="border-b border-line px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[15px] font-semibold">
                    {currentUser.name}
                  </p>
                  <span className="shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 text-[12px] font-semibold text-brand">
                    {roleLabels[role]}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-muted">
                  {currentUser.email}
                </p>
              </div>

              <div className="flex flex-col gap-0.5 p-2">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setAccountOpen(true);
                  }}
                  className="flex h-11 w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
                >
                  <UserRound className="size-4" aria-hidden />
                  Akun saya
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogoutClick}
                  disabled={loggingOut}
                  className="flex h-11 w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:opacity-60"
                >
                  <LogOut className="size-4" aria-hidden />
                  {loggingOut ? "Keluar..." : "Keluar"}
                </button>
              </div>
              <p className="border-t border-line bg-surface-muted px-3.5 py-2 text-[12px] leading-relaxed text-muted">
                Peran dan hak akses mengikuti akun dari server.
              </p>
            </div>
          )}
        </div>
      </div>
    </header>
    {failedDialogOpen && <SyncFailedDialog onClose={() => setFailedDialogOpen(false)} />}
    {accountOpen && <AccountDialog onClose={() => setAccountOpen(false)} />}
    {logoutConfirmOpen && (
      <ConfirmDialog
        title="Keluar dengan antrean belum terkirim?"
        message={`Masih ada ${logoutCount} data perubahan yang belum terkirim. Data itu tetap tersimpan di perangkat ini dan akan dikirim setelah Anda masuk lagi dengan akun toko yang sama.`}
        confirmLabel="Keluar, simpan antrean"
        onConfirm={() => void performLogout()}
        onClose={() => setLogoutConfirmOpen(false)}
      />
    )}
    </>
  );
}

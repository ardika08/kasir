import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Cloud, CloudUpload, Moon, Sun, WifiOff } from "lucide-react";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { roleLabels, roleOptions } from "../../data/users";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { getInitials } from "../../lib/format";
import { useOnlineStatus } from "../../lib/hooks";
import { todayLabel } from "../../data/mock";
import TopBarStore from "./TopBarStore";
import SyncFailedDialog from "./SyncFailedDialog";

type TopBarProps = {
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

export default function TopBar({ theme, onToggleTheme }: TopBarProps) {
  const online = useOnlineStatus();
  const { pendingCount, failedCount, failedItems } = useSyncQueue();
  const failedHasOpenBill = failedItems.some((item) => item.type !== "transaction");
  const failedHasTransaction = failedItems.some((item) => item.type === "transaction");
  const failedLabel =
    failedHasOpenBill && failedHasTransaction
      ? "transaksi & Open Bill"
      : failedHasOpenBill
        ? "Open Bill"
        : "transaksi";
  const { currentUser, role, setRole } = useCurrentUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const [failedDialogOpen, setFailedDialogOpen] = useState(false);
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

  // Satu indikator sync yang jujur dan selalu berlabel. Di HP ia tampil di bawah
  // nama toko (menggantikan alamat), supaya nama toko tidak terpotong.
  const syncStatus = (className: string) =>
    failedCount > 0 ? (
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
        title="Aplikasi tetap berjalan tanpa internet. Transaksi & Open Bill dikirim otomatis saat online."
      >
        <WifiOff className="size-4" aria-hidden />
        Offline
        {pendingCount > 0 && <span className="tabular">· {pendingCount} menunggu</span>}
      </span>
    ) : pendingCount > 0 ? (
      <span
        className={`${className} items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-brand`}
        title="Transaksi & Open Bill dikirim ke cloud secara otomatis."
      >
        <CloudUpload className="size-4" aria-hidden />
        <span className="tabular">{pendingCount} belum terkirim</span>
      </span>
    ) : (
      <span
        className={`${className} items-center gap-1.5 whitespace-nowrap text-[14px] font-medium text-muted`}
        title="Semua transaksi & Open Bill sudah tersinkron."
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

              {/* Pratinjau peran hanya untuk pemilik: kasir tidak boleh bisa
                  "menjadi" pemilik dan membuka menu yang tidak menjadi haknya. */}
              {currentUser.role === "owner" && (
              <>
              <div className="px-3.5 pb-1 pt-2.5">
                <p className="text-[13px] font-semibold text-muted">Pratinjau tampilan per peran</p>
              </div>

              <div className="px-2 pb-2">
                {roleOptions.map((option) => {
                  const selected = role === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setRole(option.value);
                        setMenuOpen(false);
                      }}
                      className={[
                        "flex min-h-11 w-full items-start justify-between gap-2 rounded-[6px] px-2 py-2 text-left transition-colors",
                        selected
                          ? "bg-brand-soft text-brand"
                          : "text-foreground hover:bg-surface-muted",
                      ].join(" ")}
                    >
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold">
                          {option.label}
                        </span>
                        <span className="block truncate text-[12px] text-muted">
                          {option.description}
                        </span>
                      </span>
                      {selected && <Check className="mt-0.5 size-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <p className="border-t border-line bg-surface-muted px-3.5 py-2 text-[12px] leading-relaxed text-muted">
                Menu dan halaman menyesuaikan peran yang dipilih.
              </p>
              </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
    {failedDialogOpen && <SyncFailedDialog onClose={() => setFailedDialogOpen(false)} />}
    </>
  );
}

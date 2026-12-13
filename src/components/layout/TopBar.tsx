import { useEffect, useRef, useState } from "react";
import { Check, Cloud, CloudUpload, Moon, Sun, WifiOff } from "lucide-react";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { roleLabels, roleOptions } from "../../data/users";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { getInitials } from "../../lib/format";
import { useOnlineStatus } from "../../lib/hooks";
import { todayLabel } from "../../data/mock";
import TopBarStore from "./TopBarStore";

type TopBarProps = {
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

export default function TopBar({ theme, onToggleTheme }: TopBarProps) {
  const online = useOnlineStatus();
  const { pendingCount } = useSyncQueue();
  const { currentUser, role, setRole } = useCurrentUser();
  const [menuOpen, setMenuOpen] = useState(false);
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

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-md md:px-6">
      <TopBarStore />

      <div className="flex items-center gap-1.5 sm:gap-2">
        <span className="mr-1 hidden text-[13px] font-medium text-muted xl:inline">
          {todayLabel}
        </span>

        <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface-muted px-2.5 py-1 text-[12px] font-medium text-muted sm:inline-flex">
          <span className="size-1.5 rounded-full bg-warning" />
          Data tiruan
        </span>

        {!online ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-warning/25 bg-warning-soft px-2.5 py-1 text-[12px] font-semibold text-warning"
            title="Aplikasi tetap berjalan tanpa internet. Transaksi menunggu sinkronisasi."
          >
            <WifiOff className="size-3.5" />
            <span className="hidden sm:inline">Offline</span>
            {pendingCount > 0 && (
              <span className="rounded-full bg-warning/15 px-1.5 text-[12px] font-semibold tabular">
                {pendingCount}
              </span>
            )}
          </span>
        ) : pendingCount > 0 ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-brand/20 bg-brand-soft px-2.5 py-1 text-[12px] font-semibold text-brand"
            title="Transaksi akan dikirim ke cloud secara otomatis."
          >
            <CloudUpload className="size-3.5" />
            <span className="hidden sm:inline">{pendingCount} antrean</span>
            <span className="sm:hidden">{pendingCount}</span>
          </span>
        ) : (
          <span
            className="hidden items-center gap-1.5 rounded-full border border-line bg-surface-muted px-2.5 py-1 text-[12px] font-medium text-muted lg:inline-flex"
            title="Semua transaksi sudah tersinkron."
          >
            <Cloud className="size-3.5 text-success" />
            Tersinkron
          </span>
        )}

        <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" />

        <button
          type="button"
          onClick={onToggleTheme}
          className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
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
            className="grid size-8 place-items-center rounded-full bg-brand text-[12px] font-semibold text-white ring-2 ring-brand/15 outline-none transition-shadow hover:ring-brand/30 focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            {getInitials(currentUser.name)}
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
            >
              <div className="border-b border-line px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[12.5px] font-semibold">
                    {currentUser.name}
                  </p>
                  <span className="shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-brand">
                    {roleLabels[role]}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[10.5px] text-muted">
                  {currentUser.email}
                </p>
              </div>

              <div className="px-3.5 pb-1 pt-2.5">
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Pratinjau tampilan
                </p>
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
                        "flex w-full items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
                        selected
                          ? "bg-brand-soft text-brand"
                          : "text-foreground hover:bg-surface-muted",
                      ].join(" ")}
                    >
                      <span className="min-w-0">
                        <span className="block text-[11.5px] font-semibold">
                          {option.label}
                        </span>
                        <span className="block truncate text-[9.5px] text-muted">
                          {option.description}
                        </span>
                      </span>
                      {selected && <Check className="mt-0.5 size-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <p className="border-t border-line bg-surface-muted px-3.5 py-2 text-[9.5px] leading-relaxed text-muted">
                Menu dan halaman menyesuaikan peran yang dipilih.
              </p>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

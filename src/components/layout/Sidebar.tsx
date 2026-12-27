import { useLayoutEffect, useRef, useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  History,
  LayoutDashboard,
  MessageCircle,
  MonitorSmartphone,
  Package,
  ReceiptText,
  Settings,
  Users,
} from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import BrandLogo from "../brand/BrandLogo";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { canAccessPath } from "../../lib/role-access";
import { useMediaQuery } from "../../lib/hooks";
import { useOpenBillCount } from "../../hooks/useOpenBillCount";

type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
};

export const navItems: NavItem[] = [
  { to: "/", label: "Kasir", icon: LayoutDashboard },
  { to: "/produk", label: "Produk", icon: Package },
  { to: "/riwayat", label: "Riwayat", icon: History },
  { to: "/open-bill", label: "Open Bill", icon: ReceiptText },
  { to: "/laporan", label: "Laporan", icon: BarChart3 },
  { to: "/wa-order", label: "WA Order", icon: MessageCircle },
  { to: "/pengaturan/pengguna", label: "Pengguna", icon: Users },
  { to: "/pengaturan/perangkat", label: "Perangkat", icon: MonitorSmartphone },
  { to: "/pengaturan", label: "Pengaturan", icon: Settings },
];

const mainPaths = ["/", "/produk", "/riwayat", "/open-bill", "/laporan", "/wa-order"];
const settingsPaths = ["/pengaturan/pengguna", "/pengaturan/perangkat", "/pengaturan"];

type SidebarLinkProps = {
  item: NavItem;
  collapsed: boolean;
  /** Jumlah tenang di samping item (mis. Open Bill tersimpan); 0 = tidak tampil. */
  count?: number;
};

/** Badge jumlah di pojok ikon (sidebar ciut, navigasi bawah). Netral, bukan alarm. */
export function NavCountBadge({ count, className = "" }: { count: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={[
        "absolute -right-3 -top-2 grid h-[18px] min-w-[18px] place-items-center rounded-[4px] border border-line bg-surface px-1 text-[12px] font-semibold leading-none text-foreground tabular",
        className,
      ].join(" ")}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function SidebarLink({ item, collapsed, count = 0 }: SidebarLinkProps) {
  const Icon = item.icon;
  const label = count > 0 ? `${item.label}, ${count} tersimpan` : item.label;

  return (
    <NavLink
      to={item.to}
      end={item.to === "/" || item.to === "/pengaturan"}
      title={collapsed ? label : undefined}
      aria-label={label}
      className={({ isActive }) =>
        [
          "flex shrink-0 items-center rounded-[6px] transition-colors",
          collapsed
            ? "h-14 flex-col justify-center gap-1 px-0 text-[12px] leading-none"
            : "h-14 flex-col justify-center gap-1 px-0 text-[12px] leading-none lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px] lg:leading-normal",
          isActive
            ? "bg-brand-soft font-bold text-brand"
            : "font-medium text-muted hover:bg-surface-muted hover:text-foreground",
        ].join(" ")
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative shrink-0">
            <Icon className="size-5" strokeWidth={isActive ? 2.3 : 1.8} aria-hidden />
            {count > 0 && <NavCountBadge count={count} className={collapsed ? "" : "lg:hidden"} />}
          </span>
          <span className={collapsed ? "whitespace-nowrap" : "whitespace-nowrap lg:truncate"}>{item.label}</span>
          {count > 0 && !collapsed && (
            <span aria-hidden className="ml-auto hidden text-[13px] font-medium text-muted tabular lg:inline">
              {count}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

export default function Sidebar() {
  const { role } = useCurrentUser();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const openBillCount = useOpenBillCount();
  // Pilihan pengguna untuk membuka sidebar penuh di halaman Kasir walaupun
  // otomatis menciut di bawah 1366px. Tidak disimpan (sesi saja).
  const [kasirExpanded, setKasirExpanded] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  // F6: lebar sidebar nyata (76px ciut / 228px penuh, 0 di <768px) ditulis ke
  // CSS variable agar Toast bisa memusatkan diri di kolom produk.
  useLayoutEffect(() => {
    const el = asideRef.current;
    if (!el) return;
    const update = () => {
      document.documentElement.style.setProperty("--sidebar-w", `${el.getBoundingClientRect().width}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--sidebar-w");
    };
  }, []);

  // Halaman Kasir di tablet landscape & laptop kecil (1024–1365px): sidebar
  // memakan 228px dan memotong tab kategori (di 1280px "Sembako" terpotong).
  // Ciutkan otomatis ke ikon + label kecil; di halaman lain dan di ≥1366px perilaku
  // tetap mengikuti preferensi manual.
  const isKasirRoute = pathname === "/";
  const isNarrowDesktop = useMediaQuery("(max-width: 1365.98px)");
  const autoCollapseKasir = isKasirRoute && isNarrowDesktop;
  const effectiveCollapsed = autoCollapseKasir ? !kasirExpanded : collapsed;

  // Di mode ciut-otomatis (Kasir <1366px), tombol hanya memengaruhi pilihan
  // sementara di Kasir; preferensi manual `collapsed` untuk halaman lain tetap utuh.
  const handleCollapse = () => {
    if (autoCollapseKasir) setKasirExpanded(false);
    else setCollapsed(true);
  };

  const handleExpand = () => {
    if (autoCollapseKasir) setKasirExpanded(true);
    else setCollapsed(false);
  };

  const allowedItems = navItems.filter((item) => canAccessPath(role, item.to));
  const mainItems = allowedItems.filter((item) => mainPaths.includes(item.to));
  const settingsItems = allowedItems.filter((item) => settingsPaths.includes(item.to));

  return (
    <aside
      ref={asideRef}
      className={[
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface md:flex",
        effectiveCollapsed ? "w-[76px]" : "w-[76px] lg:w-[228px]",
      ].join(" ")}
    >
      <div
        className={[
          "flex h-16 items-center border-b border-line",
          effectiveCollapsed ? "justify-center px-3" : "justify-center px-3 lg:justify-between lg:px-4",
        ].join(" ")}
      >
        <NavLink to="/" className="flex min-w-0 items-center gap-2.5" aria-label="KasirFlow, ke Kasir">
          {effectiveCollapsed ? (
            <BrandLogo variant="mark" className="h-8 w-8 shrink-0" label={null} />
          ) : (
            <>
              <BrandLogo variant="mark" className="h-8 w-8 shrink-0 lg:hidden" label={null} />
              <BrandLogo variant="horizontal" className="hidden h-7 w-auto shrink-0 lg:block" label={null} />
            </>
          )}
        </NavLink>

        {!effectiveCollapsed && (
          <button
            type="button"
            onClick={handleCollapse}
            className="hidden size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground lg:grid"
            aria-label="Perkecil sidebar"
            title="Perkecil"
          >
            <ChevronLeft className="size-4" />
          </button>
        )}
      </div>

      <nav className={`scrollbar-thin flex flex-1 flex-col gap-1 overflow-y-auto px-1 py-3 ${effectiveCollapsed ? "" : "lg:px-3"}`} aria-label="Navigasi utama">
        {mainItems.map((item) => (
          <SidebarLink
            key={item.to}
            item={item}
            collapsed={effectiveCollapsed}
            count={item.to === "/open-bill" ? openBillCount : 0}
          />
        ))}
      </nav>

      {settingsItems.length > 0 && (
        <div className={`flex flex-col gap-1 border-t border-line px-1 py-3 ${effectiveCollapsed ? "" : "lg:px-3"}`} role="navigation" aria-label="Pengaturan">
          {settingsItems.map((item) => (
            <SidebarLink key={item.to} item={item} collapsed={effectiveCollapsed} />
          ))}
        </div>
      )}

      {effectiveCollapsed && (
        <div className="hidden border-t border-line p-3 lg:block">
          <button
            type="button"
            onClick={handleExpand}
            className="grid h-11 w-full place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Perluas sidebar"
            title="Perluas"
          >
            <ChevronLeft className="size-4 rotate-180" />
          </button>
        </div>
      )}
    </aside>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  History,
  LayoutDashboard,
  MessageCircle,
  MonitorSmartphone,
  Package,
  ReceiptText,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { canAccessPath } from "../../lib/role-access";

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

const mainPaths = ["/", "/produk", "/riwayat", "/open-bill", "/laporan"];

type SidebarLinkProps = {
  item: NavItem;
  collapsed: boolean;
};

function SidebarLink({ item, collapsed }: SidebarLinkProps) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.to === "/" || item.to === "/pengaturan"}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        [
          "group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand/25",
          collapsed ? "lg:justify-center lg:px-0" : "",
          isActive
            ? "bg-brand-soft font-semibold text-brand"
            : "font-medium text-muted hover:bg-surface-muted hover:text-foreground",
        ].join(" ")
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className="size-[18px] shrink-0 transition-colors"
            strokeWidth={isActive ? 2.1 : 1.8}
          />
          <span className={collapsed ? "hidden lg:hidden" : "hidden truncate lg:inline"}>
            {item.label}
          </span>
        </>
      )}
    </NavLink>
  );
}

export default function Sidebar() {
  const { role } = useCurrentUser();
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const allowedItems = navItems.filter((item) => canAccessPath(role, item.to));

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const keyword = query.trim().toLowerCase();
  const filterItems = (items: NavItem[]) =>
    keyword.length === 0
      ? items
      : items.filter((item) => item.label.toLowerCase().includes(keyword));

  const mainMenuItems = allowedItems.filter((item) => mainPaths.includes(item.to));
  const channelItems = allowedItems.filter((item) => item.to === "/wa-order");
  const bottomItems = allowedItems.filter(
    (item) =>
      item.to === "/pengaturan/pengguna" ||
      item.to === "/pengaturan/perangkat" ||
      item.to === "/pengaturan",
  );

  const filteredMain = filterItems(mainMenuItems);
  const filteredChannels = filterItems(channelItems);
  const filteredBottom = filterItems(bottomItems);
  const hasResults =
    filteredMain.length + filteredChannels.length + filteredBottom.length > 0;

  const sectionLabelClass = collapsed
    ? "hidden"
    : "mb-1 hidden px-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted lg:block";

  return (
    <aside
      className={[
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface md:flex",
        collapsed ? "w-[84px] lg:w-[84px]" : "w-[84px] lg:w-[248px]",
      ].join(" ")}
    >
      <div
        className={[
          "flex items-center py-5",
          collapsed ? "justify-center px-3" : "justify-between px-4",
        ].join(" ")}
      >
        <NavLink to="/" className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-[14px] font-semibold text-white">
            K
          </span>
          <span
            className={[
              "truncate text-[18px] font-semibold tracking-tight text-foreground",
              collapsed ? "lg:hidden" : "hidden lg:block",
            ].join(" ")}
          >
            KasirPro
          </span>
        </NavLink>

        <button
          type="button"
          onClick={() => setCollapsed((current) => !current)}
          className="hidden size-7 shrink-0 place-items-center rounded-md border border-line bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-foreground lg:grid"
          aria-label={collapsed ? "Perluas sidebar" : "Perkecil sidebar"}
          title={collapsed ? "Perluas" : "Perkecil"}
        >
          <ChevronLeft
            className={["size-3.5 transition-transform", collapsed ? "rotate-180" : ""].join(" ")}
          />
        </button>
      </div>

      {!collapsed && (
        <div className="relative mx-3 mb-4 hidden lg:block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari menu…"
            className="h-9 w-full rounded-lg border border-line bg-surface-muted pl-8 pr-12 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted focus:border-brand/40 focus:bg-surface focus:ring-2 focus:ring-brand/10"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-surface px-1.5 py-0.5 text-[12px] font-semibold text-muted">
            ⌘K
          </kbd>
        </div>
      )}

      <nav className="scrollbar-thin flex flex-1 flex-col overflow-y-auto px-3 pb-3" aria-label="Navigasi utama">
        <p className={sectionLabelClass}>Menu Utama</p>
        <div className="flex flex-col gap-0.5">
          {filteredMain.map((item) => (
            <SidebarLink key={item.to} item={item} collapsed={collapsed} />
          ))}
        </div>

        {filteredChannels.length > 0 && (
          <>
            <p className={[sectionLabelClass, "mt-4"].join(" ")}>Kanal Penjualan</p>
            <div className="flex flex-col gap-0.5">
              {filteredChannels.map((item) => (
                <SidebarLink key={item.to} item={item} collapsed={collapsed} />
              ))}
            </div>
          </>
        )}

        {!hasResults && !collapsed && (
          <p className="mt-4 px-2 text-[12.5px] leading-relaxed text-muted">
            Menu “{query.trim()}” tidak ditemukan.
          </p>
        )}
      </nav>

      <div className={filteredBottom.length > 0 ? "border-t border-line p-3" : "p-3"}>
        {filteredBottom.map((item) => (
          <SidebarLink key={item.to} item={item} collapsed={collapsed} />
        ))}
        {!collapsed && filteredBottom.length > 0 && (
          <p className="mt-2 hidden px-2 text-[12px] text-muted lg:block">
            KasirPro v0.1 · Offline-first
          </p>
        )}
      </div>
    </aside>
  );
}

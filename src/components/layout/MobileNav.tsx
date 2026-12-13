import { NavLink } from "react-router-dom";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { canAccessPath } from "../../lib/role-access";
import { navItems } from "./Sidebar";

const mobilePaths = ["/", "/produk", "/riwayat", "/open-bill", "/wa-order", "/laporan"];

export default function MobileNav() {
  const { role } = useCurrentUser();

  const mobileItems = mobilePaths.flatMap((path) => {
    const item = navItems.find((navItem) => navItem.to === path);
    return item && canAccessPath(role, path) ? [item] : [];
  });

  if (mobileItems.length < 2) return null;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      aria-label="Navigasi bawah"
    >
      <div
        className="grid"
        style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}
      >
        {mobileItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                [
                  "relative flex flex-col items-center gap-1 py-2.5 text-[11px] outline-none transition-colors focus-visible:bg-surface-muted",
                  isActive ? "font-semibold text-brand" : "font-medium text-muted",
                ].join(" ")
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="size-[18px]" strokeWidth={isActive ? 2.2 : 1.8} />
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand" />
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

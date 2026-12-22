import { NavLink } from "react-router-dom";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { canAccessPath } from "../../lib/role-access";
import { useOpenBillCount } from "../../hooks/useOpenBillCount";
import { NavCountBadge, navItems } from "./Sidebar";

const mobilePaths = ["/", "/produk", "/riwayat", "/open-bill", "/wa-order", "/laporan"];

export default function MobileNav() {
  const { role } = useCurrentUser();
  const openBillCount = useOpenBillCount();

  const mobileItems = mobilePaths.flatMap((path) => {
    const item = navItems.find((navItem) => navItem.to === path);
    return item && canAccessPath(role, path) ? [item] : [];
  });

  if (mobileItems.length < 2) return null;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      aria-label="Navigasi bawah"
    >
      <div
        className="grid h-[62px]"
        style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}
      >
        {mobileItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              aria-label={
                item.to === "/open-bill" && openBillCount > 0
                  ? `${item.label}, ${openBillCount} tersimpan`
                  : undefined
              }
              className={({ isActive }) =>
                [
                  "relative flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[12px] leading-none transition-colors focus-visible:bg-surface-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-brand",
                  isActive ? "font-bold text-brand" : "font-medium text-muted",
                ].join(" ")
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative">
                    <Icon className="size-5" strokeWidth={isActive ? 2.3 : 1.8} aria-hidden />
                    {item.to === "/open-bill" && openBillCount > 0 && <NavCountBadge count={openBillCount} />}
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                  {isActive && (
                    <span aria-hidden className="absolute inset-x-3 top-0 h-[3px] bg-brand" />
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

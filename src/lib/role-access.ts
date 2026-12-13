import type { UserRole } from "../data/users";

const allowedPaths: Record<UserRole, string[]> = {
  owner: ["*"],
  admin: ["/", "/produk", "/riwayat", "/open-bill", "/laporan", "/wa-order"],
  cashier: ["/", "/riwayat", "/open-bill", "/wa-order"],
  warehouse: ["/produk"],
};

export const roleLandingPath: Record<UserRole, string> = {
  owner: "/",
  admin: "/",
  cashier: "/",
  warehouse: "/produk",
};

export function canAccessPath(role: UserRole, pathname: string): boolean {
  const paths = allowedPaths[role];
  if (paths.includes("*")) return true;

  return paths.some((path) =>
    path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`),
  );
}

import type { UserRole } from "../data/users";

const allowedPaths: Record<UserRole, string[]> = {
  owner: ["*"],
  admin: ["/", "/produk", "/riwayat", "/open-bill", "/laporan", "/wa-order"],
  cashier: ["/", "/produk", "/riwayat", "/open-bill", "/wa-order"],
  warehouse: ["/produk"],
};

export const roleLandingPath: Record<UserRole, string> = {
  owner: "/",
  admin: "/",
  cashier: "/",
  warehouse: "/produk",
};

const catalogManagePaths = ["/produk/satuan", "/produk/supplier"];

function isCatalogManagePath(pathname: string): boolean {
  return catalogManagePaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export function canAccessPath(role: UserRole, pathname: string): boolean {
  const paths = allowedPaths[role];
  if (paths.includes("*")) return true;

  // Kasir hanya boleh membaca daftar produk; kelola satuan/supplier khusus pengelola katalog.
  if (isCatalogManagePath(pathname) && role !== "admin" && role !== "warehouse") {
    return false;
  }

  return paths.some((path) =>
    path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`),
  );
}

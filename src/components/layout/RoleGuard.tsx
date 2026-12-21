import { ArrowLeft, Info, LockKeyhole } from "lucide-react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { roleLabels } from "../../data/users";
import { canAccessPath, roleLandingPath } from "../../lib/role-access";

export default function RoleGuard() {
  const { role } = useCurrentUser();
  const location = useLocation();

  if (!canAccessPath(role, location.pathname)) {
    const landingPath = roleLandingPath[role];
    const landingLabel = landingPath === "/produk" ? "Produk & Stok" : "Kasir";

    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-[8px] border border-line bg-surface px-6 py-12 text-center sm:py-16">
          <span className="mx-auto grid size-16 place-items-center rounded-[8px] bg-warning-soft text-warning">
            <LockKeyhole className="size-8" aria-hidden />
          </span>

          <span className="mt-4 inline-flex rounded-md bg-warning-soft px-2 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-warning">
            Akses dibatasi
          </span>

          <h1 className="mt-2 text-[22px] font-semibold tracking-tight md:text-[22px]">
            Peran Anda tidak memiliki akses ke halaman ini
          </h1>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
            Peran <strong className="text-foreground">{roleLabels[role]}</strong> tidak
            memiliki izin untuk membuka halaman ini. Hubungi pemilik toko bila Anda
            membutuhkan akses tambahan.
          </p>

          <p className="mx-auto mt-3 max-w-md truncate rounded-lg bg-surface-muted px-3 py-2 text-[13px] text-muted">
            {location.pathname}
          </p>

          <div className="mt-5 flex flex-col-reverse items-center justify-center gap-2 sm:flex-row">
            <Link
              to={landingPath}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Kembali ke {landingLabel}
            </Link>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-[6px] border border-line bg-surface px-3 py-2.5">
          <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          <p className="text-[13px] leading-relaxed text-muted">
            Hak akses mengikuti peran akun dari server. Pemilik toko dapat mengubah peran
            pengguna melalui halaman Pengguna &amp; Hak Akses.
          </p>
        </div>
      </div>
    );
  }

  return <Outlet />;
}

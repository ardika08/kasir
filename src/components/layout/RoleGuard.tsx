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
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center card-shadow sm:py-16">
          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-warning-soft text-warning">
            <LockKeyhole className="size-8" />
          </span>

          <span className="mt-4 inline-flex rounded-md bg-warning-soft px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-warning">
            Akses dibatasi
          </span>

          <h1 className="mt-2 text-[22px] font-semibold tracking-tight md:text-[26px]">
            Akses tidak mencukupi
          </h1>
          <p className="mx-auto mt-1.5 max-w-md text-[12px] leading-relaxed text-muted">
            Peran <strong className="text-foreground">{roleLabels[role]}</strong> tidak
            memiliki akses ke halaman ini. Hubungi pemilik toko jika membutuhkan akses
            tambahan.
          </p>

          <p className="mx-auto mt-3 max-w-md truncate rounded-lg bg-surface-muted px-3 py-2 text-[10.5px] text-muted">
            {location.pathname}
          </p>

          <div className="mt-5 flex flex-col-reverse items-center justify-center gap-2 sm:flex-row">
            <Link
              to={landingPath}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
            >
              <ArrowLeft className="size-4" />
              Kembali ke {landingLabel}
            </Link>
          </div>

          <p className="mt-4 text-[10.5px] text-muted">
            Ingin melihat tampilan peran lain? Buka menu pengguna di kanan atas.
          </p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
          <Info className="mt-0.5 size-4 shrink-0 text-brand" />
          <p className="text-[11px] leading-relaxed text-muted">
            Hak akses mengikuti peran akun. Pemilik toko dapat mengubah peran pengguna
            melalui halaman Pengguna & Hak Akses.
          </p>
        </div>
      </div>
    );
  }

  return <Outlet />;
}

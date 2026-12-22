import { useState } from "react";
import { AlertTriangle, LogIn, LogOut, MonitorSmartphone } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useCurrentUser } from "../../context/CurrentUserContext";

export default function DeviceDisabledScreen() {
  const { session, logout } = useCurrentUser();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate("/masuk", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-md flex-col justify-center">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid size-10 place-items-center rounded-[6px] bg-brand text-[18px] font-bold text-on-brand"
          >
            K
          </span>
          <div>
            <p className="text-[18px] font-bold leading-tight">KasirPro</p>
            <p className="text-[13px] leading-tight text-muted">Buku kas warung</p>
          </div>
        </div>

        <section
          aria-labelledby="device-disabled-title"
          className="mt-5 rounded-[8px] border border-line bg-surface p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-1 size-6 shrink-0 text-danger" aria-hidden />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-danger">
                Perangkat nonaktif
              </p>
              <h1
                id="device-disabled-title"
                className="mt-1 text-[22px] font-bold leading-tight tracking-tight"
              >
                Perangkat dinonaktifkan
              </h1>
            </div>
          </div>

          <p className="mt-4 text-[15px] font-semibold leading-relaxed" role="alert">
            Perangkat dinonaktifkan, hubungi pemilik.
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
            Perangkat ini tidak dapat membuat transaksi baru atau mengirim data ke server
            sampai pemilik mengaktifkannya kembali.
          </p>

          <div className="mt-4 flex items-start gap-2.5 rounded-[6px] border border-line bg-surface-muted px-3.5 py-3">
            <MonitorSmartphone className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            <p className="text-[13px] leading-relaxed text-muted">
              Data lokal tetap aman: keranjang, Open Bill, dan antrean transaksi yang belum
              terkirim tidak dihapus dan tidak ditandai gagal. Setelah perangkat diaktifkan
              kembali, masuk lagi agar antrean dikirim otomatis.
            </p>
          </div>

          {session && (
            <p className="mt-3 truncate text-[13px] text-muted">
              Sesi tersimpan: <strong className="text-foreground">{session.user.email}</strong>
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Link
              to="/masuk"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <LogIn className="size-4" aria-hidden />
              Masuk lagi
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-line px-4 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:cursor-wait disabled:opacity-70"
            >
              <LogOut className="size-4" aria-hidden />
              {loggingOut ? "Keluar..." : "Keluar"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

import { Link, Outlet } from "react-router-dom";
import DeviceDisabledScreen from "./DeviceDisabledScreen";
import EmailVerificationBanner from "./EmailVerificationBanner";
import MobileNav from "./MobileNav";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import { useTheme } from "../../lib/hooks";
import { useSyncEngine } from "../../hooks/useSyncEngine";
import { useCurrentUser } from "../../context/CurrentUserContext";

export default function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { reauthRequired, deviceDisabled } = useCurrentUser();
  useSyncEngine();

  if (deviceDisabled) {
    return <DeviceDisabledScreen />;
  }

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[6px] focus:bg-brand focus:px-4 focus:py-2.5 focus:text-[14px] focus:font-semibold focus:text-on-brand"
      >
        Lewati ke konten
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar theme={theme} onToggleTheme={toggleTheme} />
        {reauthRequired && (
          <div
            role="status"
            className="border-b border-warning/55 bg-warning-soft px-4 py-2.5 text-[14px] leading-snug text-warning md:px-6"
          >
            <span className="font-semibold">Perlu masuk lagi.</span> Sesi akun berakhir,
            sinkronisasi dihentikan sementara. Transaksi dan open bill tetap tersimpan di
            perangkat.{" "}
            <Link to="/masuk" className="font-semibold underline underline-offset-2">
              Masuk lagi
            </Link>
          </div>
        )}
        <EmailVerificationBanner />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-24 pt-4 focus:outline-none md:px-6 md:pb-6 md:pt-5"
        >
          <Outlet />
        </main>
        <MobileNav />
      </div>
    </div>
  );
}

import { Outlet } from "react-router-dom";
import MobileNav from "./MobileNav";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import { useTheme } from "../../lib/hooks";
import { useSyncEngine } from "../../hooks/useSyncEngine";

export default function AppShell() {
  const { theme, toggleTheme } = useTheme();
  useSyncEngine();

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar theme={theme} onToggleTheme={toggleTheme} />
        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-24 pt-4 md:px-6 md:pb-6 md:pt-5">
          <Outlet />
        </main>
        <MobileNav />
      </div>
    </div>
  );
}

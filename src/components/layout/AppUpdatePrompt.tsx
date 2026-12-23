import { useEffect, useState } from "react";
import { Info, RefreshCw, X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useRegisterSW } from "virtual:pwa-register/react";
import { CART_STORAGE_KEY } from "../../lib/cart";
import { readStorage } from "../../lib/storage";

/**
 * Service worker (vite-plugin-pwa, registerType "prompt").
 *
 * - Versi baru TIDAK pernah dipasang otomatis: kasir yang menekan "Muat ulang".
 * - Ajakan muat ulang ditahan selama ada dialog/lembar terbuka (mis. sheet
 *   Pembayaran) atau keranjang Kasir masih berisi, lalu muncul sendiri begitu
 *   kasir senggang. Tidak memblokir apa pun.
 * - "Siap dipakai tanpa internet" hanya diberitahukan sekali per perangkat.
 */

const OFFLINE_READY_KEY = "kasirpro:pwa-offline-ready:v1";
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const SNOOZE_MS = 60 * 60 * 1000;
const BUSY_POLL_MS = 1000;
const OFFLINE_READY_VISIBLE_MS = 4000;

function cartHasItems(): boolean {
  const stored = readStorage<{ items?: unknown } | null>(CART_STORAGE_KEY, null);
  return Array.isArray(stored?.items) && stored.items.length > 0;
}

function dialogOpen(): boolean {
  return (
    document.body.style.overflow === "hidden" ||
    document.querySelector('[aria-modal="true"]') !== null
  );
}

function offlineReadyAnnounced(): boolean {
  try {
    return window.localStorage.getItem(OFFLINE_READY_KEY) === "1";
  } catch {
    return true;
  }
}

function markOfflineReadyAnnounced(): void {
  try {
    window.localStorage.setItem(OFFLINE_READY_KEY, "1");
  } catch {
    // Penyimpanan diblokir: cukup tidak mengingat.
  }
}

const barClass =
  "print-hide fixed z-[44] flex max-w-[min(30rem,calc(100vw-2rem))] items-center gap-2.5 rounded-[6px] bg-foreground px-4 py-2.5 text-[15px] font-semibold text-background shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] " +
  "left-1/2 -translate-x-1/2 bottom-[calc(148px+env(safe-area-inset-bottom))] " +
  "md:left-[calc(var(--sidebar-w,76px)+16px)] md:translate-x-0 md:bottom-[100px] lg:bottom-6";

export default function AppUpdatePrompt() {
  const { pathname } = useLocation();
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Tab kasir bisa terbuka berhari-hari: periksa versi baru tiap jam saat online.
      window.setInterval(() => {
        if (!navigator.onLine || registration.installing) return;
        registration.update().catch(() => {
          // Gagal memeriksa (mis. sinyal putus): coba lagi di jadwal berikutnya.
        });
      }, UPDATE_CHECK_INTERVAL_MS);
    },
  });

  const [busy, setBusy] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [reloading, setReloading] = useState(false);

  // Tahan ajakan selama kasir sedang bertransaksi.
  useEffect(() => {
    if (!needRefresh) return;
    const check = () => {
      setBusy(dialogOpen() || (pathname === "/" && cartHasItems()));
      setNow(Date.now());
    };
    check();
    const timer = window.setInterval(check, BUSY_POLL_MS);
    return () => window.clearInterval(timer);
  }, [needRefresh, pathname]);

  // Pemberitahuan siap offline: sekali per perangkat, hilang sendiri.
  useEffect(() => {
    if (!offlineReady) return;
    if (offlineReadyAnnounced()) {
      setOfflineReady(false);
      return;
    }
    markOfflineReadyAnnounced();
    const timer = window.setTimeout(() => setOfflineReady(false), OFFLINE_READY_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [offlineReady, setOfflineReady]);

  const showUpdate = needRefresh && !busy && now >= snoozedUntil;

  if (showUpdate) {
    return (
      <div role="status" aria-live="polite" className={barClass}>
        <RefreshCw aria-hidden className="size-[18px] shrink-0 opacity-80" />
        <span className="min-w-0">Versi baru tersedia</span>
        <button
          type="button"
          disabled={reloading}
          onClick={() => {
            setReloading(true);
            void updateServiceWorker(true);
          }}
          className="-my-1.5 ml-1 inline-flex min-h-11 shrink-0 items-center rounded-[6px] bg-background/15 px-3 text-[14px] font-semibold text-background transition-colors hover:bg-background/25 disabled:cursor-wait disabled:opacity-60"
        >
          {reloading ? "Memuat..." : "Muat ulang"}
        </button>
        <button
          type="button"
          onClick={() => setSnoozedUntil(Date.now() + SNOOZE_MS)}
          aria-label="Nanti saja"
          title="Nanti saja"
          className="-my-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-[6px] text-background/80 transition-colors hover:bg-background/15 hover:text-background"
        >
          <X aria-hidden className="size-[18px]" />
        </button>
      </div>
    );
  }

  if (offlineReady && !needRefresh) {
    return (
      <div role="status" aria-live="polite" className={barClass}>
        <Info aria-hidden className="size-[18px] shrink-0 opacity-80" />
        <span className="min-w-0">Siap dipakai tanpa internet</span>
      </div>
    );
  }

  return null;
}

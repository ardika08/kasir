import { useCallback, useEffect, useRef, useState } from "react";
import { AuthFieldError } from "./AuthPageLayout";
import { loadTurnstile, TURNSTILE_SITE_KEY, turnstileEnabled } from "../../lib/turnstile";

type TurnstileFieldProps = {
  id: string;
  /** Token baru dari Cloudflare, atau null bila kedaluwarsa/di-reset. */
  onToken: (token: string | null) => void;
  /** Naikkan angkanya untuk me-reset widget (token sekali pakai, mis. setelah submit gagal). */
  resetSignal: number;
  /** Pesan 422 `cf_turnstile_token` dari server. */
  error?: string;
  /** Token sudah ada? Dipakai untuk teks bantuan. */
  hasToken: boolean;
  action?: string;
};

type LoadState = "loading" | "ready" | "failed";

function currentTheme(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/**
 * Widget verifikasi Cloudflare Turnstile dalam gaya Buku kas: tanpa bingkai
 * tambahan, teks bantuan 13px tinta pudar, galat 13px merah. Tidak merender
 * apa pun bila VITE_TURNSTILE_SITE_KEY kosong.
 */
export default function TurnstileField(props: TurnstileFieldProps) {
  if (!turnstileEnabled) return null;
  return <TurnstileWidget {...props} />;
}

function TurnstileWidget({ id, onToken, resetSignal, error, hasToken, action }: TurnstileFieldProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | undefined>(undefined);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [widgetFailed, setWidgetFailed] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(currentTheme);
  const [attempt, setAttempt] = useState(0);

  // Widget tidak bisa berganti tema setelah dirender: ikuti kelas `dark` di <html>.
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(currentTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const resetWidget = () => {
      const widgetId = widgetIdRef.current;
      if (cancelled || widgetId === undefined) return;
      try {
        window.turnstile?.reset(widgetId);
      } catch {
        // widget sudah hilang
      }
    };
    setLoadState("loading");
    setWidgetFailed(false);

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        const container = containerRef.current;
        widgetIdRef.current = turnstile.render(container, {
          sitekey: TURNSTILE_SITE_KEY,
          theme,
          language: "id",
          // "flexible" minimal 300px; layar sangat sempit memakai "compact".
          size: container.clientWidth < 300 ? "compact" : "flexible",
          action,
          callback: (token) => {
            setWidgetFailed(false);
            onTokenRef.current(token);
          },
          // Token kedaluwarsa/challenge habis waktu: kosongkan token (submit nonaktif)
          // dan minta token baru sendiri, bukan lewat refresh otomatis Turnstile.
          "refresh-expired": "manual",
          "refresh-timeout": "manual",
          "expired-callback": () => {
            onTokenRef.current(null);
            resetWidget();
          },
          "timeout-callback": () => {
            onTokenRef.current(null);
            resetWidget();
          },
          "error-callback": () => {
            setWidgetFailed(true);
            onTokenRef.current(null);
            // false = biarkan Turnstile mencoba ulang sendiri.
            return false;
          },
        });
        setLoadState("ready");
      })
      .catch(() => {
        if (!cancelled) setLoadState("failed");
      });

    return () => {
      cancelled = true;
      const widgetId = widgetIdRef.current;
      widgetIdRef.current = undefined;
      if (widgetId !== undefined) {
        try {
          window.turnstile?.remove(widgetId);
        } catch {
          // widget sudah hilang
        }
      }
      onTokenRef.current(null);
    };
  }, [theme, attempt, action]);

  // Reset setelah submit gagal: token Turnstile hanya berlaku sekali.
  const firstReset = useRef(true);
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    const widgetId = widgetIdRef.current;
    if (widgetId === undefined) return;
    try {
      window.turnstile?.reset(widgetId);
    } catch {
      // abaikan; widget akan dirender ulang saat dibutuhkan
    }
    onTokenRef.current(null);
  }, [resetSignal]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  const errorId = `${id}-error`;
  const helpId = `${id}-help`;

  return (
    <div>
      <div
        ref={containerRef}
        id={id}
        className={loadState === "failed" ? "hidden" : "min-h-[65px] w-full"}
      />
      {loadState === "failed" ? (
        <div
          role="alert"
          className="rounded-[6px] border border-warning/55 bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning"
        >
          <p>
            Verifikasi keamanan tidak bisa dimuat. Pastikan perangkat terhubung ke internet dan
            tidak ada pemblokir iklan yang menghalangi challenges.cloudflare.com.
          </p>
          <button
            type="button"
            onClick={retry}
            className="-mx-1 mt-1 inline-flex min-h-11 items-center rounded-[6px] px-1 font-semibold underline underline-offset-2"
          >
            Coba muat lagi
          </button>
        </div>
      ) : error ? (
        <AuthFieldError id={errorId} message={error} />
      ) : !hasToken ? (
        <p id={helpId} className="mt-1.5 text-[13px] leading-snug text-muted">
          {widgetFailed
            ? "Verifikasi belum berhasil, sedang dicoba lagi..."
            : loadState === "loading"
              ? "Memuat verifikasi keamanan..."
              : "Selesaikan verifikasi keamanan di atas untuk melanjutkan."}
        </p>
      ) : null}
    </div>
  );
}

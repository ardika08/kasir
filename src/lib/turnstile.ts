// Cloudflare Turnstile (anti-bot) untuk Daftar dan Lupa sandi.
//
// Kontrak dengan backend: token dikirim sebagai `cf_turnstile_token` di body JSON
// POST /api/auth/register dan POST /api/auth/forgot-password. Bila
// VITE_TURNSTILE_SITE_KEY kosong (dev), widget tidak dirender dan field tidak dikirim.

export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
export const turnstileEnabled = TURNSTILE_SITE_KEY !== "";

/** Nama field di body request dan di `errors` balasan 422. */
export const TURNSTILE_FIELD = "cf_turnstile_token";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_ID = "cf-turnstile-script";
const LOAD_TIMEOUT_MS = 15_000;

export type TurnstileRenderOptions = {
  sitekey: string;
  theme?: "light" | "dark" | "auto";
  language?: string;
  size?: "normal" | "flexible" | "compact";
  action?: string;
  "refresh-expired"?: "auto" | "manual" | "never";
  "refresh-timeout"?: "auto" | "manual" | "never";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (code?: string) => boolean | void;
  "timeout-callback"?: () => void;
};

export type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string | undefined;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

/** Muat skrip Turnstile sekali, hanya saat halaman yang membutuhkannya dibuka. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;

  loading = new Promise<TurnstileApi>((resolve, reject) => {
    document.getElementById(SCRIPT_ID)?.remove();
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = SCRIPT_URL;
    script.async = true;
    script.defer = true;

    const fail = () => {
      window.clearTimeout(timer);
      script.remove();
      loading = null; // boleh dicoba lagi
      reject(new Error("turnstile_load_failed"));
    };
    const timer = window.setTimeout(fail, LOAD_TIMEOUT_MS);

    script.onload = () => {
      window.clearTimeout(timer);
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        fail();
      }
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return loading;
}

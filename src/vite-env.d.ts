/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** Base URL API; kosong = "/api" (domain yang sama). */
  readonly VITE_API_URL?: string;
  /** Site key Cloudflare Turnstile; kosong = widget tidak dirender (dev). */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  /** Origin foto produk (mis. URL publik R2) untuk cache foto di service worker. */
  readonly VITE_PHOTO_ORIGIN?: string;
}

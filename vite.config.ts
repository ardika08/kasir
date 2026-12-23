import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

type NodeEnv = Record<string, string | undefined>;
const nodeEnv: NodeEnv =
  (globalThis as { process?: { env?: NodeEnv } }).process?.env ?? {};

const apiPort = nodeEnv.KASIRPRO_API_PORT ?? "8000";

function backendProxy(): Record<string, ProxyOptions> {
  const target = `http://127.0.0.1:${apiPort}`;
  return {
    "/api": { target, changeOrigin: true },
    // Foto produk disk lokal disajikan backend lewat storage:link.
    "/storage": { target, changeOrigin: true },
  };
}

/** Origin foto produk (mis. URL publik Cloudflare R2), tanpa garis miring di akhir. */
function photoOriginPattern(value: string | undefined): RegExp | null {
  const trimmed = (value ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const origin = new URL(trimmed).origin;
    return new RegExp(`^${origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/`);
  } catch {
    return null;
  }
}

const THIRTY_DAYS = 60 * 60 * 24 * 30;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  const photoOrigin = photoOriginPattern(env.VITE_PHOTO_ORIGIN);

  const photoCacheOptions = {
    cacheName: "kasirpro-product-photos",
    expiration: { maxEntries: 200, maxAgeSeconds: THIRTY_DAYS, purgeOnQuotaError: true },
    cacheableResponse: { statuses: [0, 200] },
  };

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        // Jangan pernah memuat ulang sendiri di tengah transaksi: pengguna yang memilih.
        registerType: "prompt",
        // Registrasi dilakukan dari React (src/components/layout/AppUpdatePrompt.tsx).
        injectRegister: false,
        strategies: "generateSW",
        // Ikon & favicon di public/ sudah tercakup globPatterns di bawah.
        includeManifestIcons: false,
        manifest: {
          id: "/",
          name: "KasirPro",
          short_name: "KasirPro",
          description: "Aplikasi kasir & POS offline-first untuk UMKM. Lebih dari Sekadar Kasir.",
          lang: "id",
          dir: "ltr",
          start_url: "/",
          scope: "/",
          display: "standalone",
          orientation: "any",
          theme_color: "#1f41bb",
          background_color: "#f3f6f1",
          categories: ["business", "finance", "productivity"],
          icons: [
            { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
            { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
            {
              src: "maskable-icon-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,woff2,svg,png,ico,webmanifest}"],
          navigateFallback: "/index.html",
          // Rute server (Laravel) tidak boleh dijawab dengan app shell.
          navigateFallbackDenylist: [
            /^\/api(?:\/|$)/,
            /^\/storage\//,
            /^\/up(?:\/|$|\?)/,
            /^\/sanctum(?:\/|$)/,
          ],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          // /api/* sengaja TIDAK punya aturan runtime: SW tidak pernah meng-cache
          // balasan API (data offline dikelola aplikasi sendiri lewat antrean sync).
          runtimeCaching: [
            {
              // Foto produk disk lokal (same-origin /storage/...).
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && url.pathname.startsWith("/storage/"),
              handler: "CacheFirst",
              options: photoCacheOptions,
            },
            photoOrigin
              ? {
                  // Foto produk dari origin yang ditentukan (VITE_PHOTO_ORIGIN, mis. R2).
                  urlPattern: photoOrigin,
                  handler: "CacheFirst",
                  options: photoCacheOptions,
                }
              : {
                  // Tanpa VITE_PHOTO_ORIGIN: gambar https lintas origin mana pun.
                  urlPattern: ({ url, request, sameOrigin }) =>
                    !sameOrigin &&
                    url.protocol === "https:" &&
                    request.destination === "image" &&
                    !url.pathname.startsWith("/api/"),
                  handler: "CacheFirst",
                  options: photoCacheOptions,
                },
          ],
        },
        // SW mati di `npm run dev` agar HMR tidak terganggu.
        devOptions: { enabled: false },
      }),
    ],
    build: {
      // Tanpa source map di produksi (default Vite, ditulis eksplisit).
      sourcemap: false,
    },
    server: {
      proxy: backendProxy(),
    },
    preview: {
      proxy: backendProxy(),
    },
  };
});

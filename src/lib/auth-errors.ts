import { ApiError } from "./api";

export function describeAuthError(error: unknown, fallback: string, action = "melanjutkan"): string {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return `Perangkat sedang offline. Sambungkan internet untuk ${action}.`;
  }

  if (error instanceof ApiError) {
    switch (error.kind) {
      case "offline":
        return `Perangkat sedang offline. Sambungkan internet untuk ${action}.`;
      case "network":
        return "Server KasirFlow sedang tidak bisa dihubungi. Internet perangkat ini tersambung; coba lagi beberapa saat lagi.";
      case "timeout":
        return "Server KasirFlow terlalu lama merespons. Coba lagi beberapa saat lagi.";
      case "server":
        return "Server KasirFlow sedang bermasalah. Coba lagi beberapa saat lagi.";
      case "rate_limited":
        return error.message || "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
      default:
        return error.message || fallback;
    }
  }

  return fallback;
}

import type { DeviceType } from "../data/devices";

export const DEVICE_ID_STORAGE_KEY = "kasirpro:device-id:v1";

export type DeviceIdentity = {
  id: string;
  name: string;
  type: DeviceType;
  os: string;
  browser: string;
};

function generateDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getDeviceId(): string {
  if (typeof window === "undefined") return "server";

  try {
    const stored = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (stored && stored.trim() !== "" && stored.length <= 100) return stored;
  } catch {
    // Penyimpanan bisa diblokir; id sementara tetap dipakai di sesi ini.
  }

  const next = generateDeviceId();
  try {
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, next);
  } catch {
    // abaikan
  }
  return next;
}

function detectDeviceType(userAgent: string): DeviceType {
  const touchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints ?? 0 : 0;

  if (/iPad|Tablet|PlayBook|Silk/i.test(userAgent)) return "tablet";
  if (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) return "tablet";
  if (/Mobi|iPhone|iPod|Windows Phone/i.test(userAgent)) return "phone";
  if (/Macintosh/i.test(userAgent) && touchPoints > 1) return "tablet";

  return "desktop";
}

function detectOs(userAgent: string): string {
  const android = userAgent.match(/Android\s([\d.]+)/i);
  if (android) return `Android ${android[1]}`;
  if (/Windows NT/i.test(userAgent)) return "Windows";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "iOS";
  if (/Mac OS X/i.test(userAgent)) return "macOS";
  if (/CrOS/i.test(userAgent)) return "ChromeOS";
  if (/Linux/i.test(userAgent)) return "Linux";
  return "OS tidak dikenal";
}

function detectBrowser(userAgent: string): string {
  if (/Edg\//i.test(userAgent)) return "Edge";
  if (/OPR\//i.test(userAgent)) return "Opera";
  if (/Firefox\//i.test(userAgent)) return "Firefox";
  if (/Chrome\//i.test(userAgent) || /CriOS\//i.test(userAgent)) return "Chrome";
  if (/Safari\//i.test(userAgent)) return "Safari";
  return "Browser";
}

function defaultDeviceName(type: DeviceType, os: string, browser: string): string {
  const typeLabel =
    type === "phone" ? "Ponsel" : type === "tablet" ? "Tablet" : type === "printer" ? "Printer" : "Komputer";

  if (browser !== "Browser" && os !== "OS tidak dikenal") return `${browser} di ${os}`;
  if (os !== "OS tidak dikenal") return `${typeLabel} ${os}`;
  return `${typeLabel} Kasir`;
}

export function getDeviceIdentity(): DeviceIdentity {
  const id = getDeviceId();
  const userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const type = detectDeviceType(userAgent);
  const os = detectOs(userAgent);
  const browser = detectBrowser(userAgent);

  return {
    id,
    name: defaultDeviceName(type, os, browser).slice(0, 100),
    type,
    os,
    browser,
  };
}

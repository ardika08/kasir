import { storeProfile } from "./mock";

export type CatalogWhatsAppMode = "store" | "custom";

export type CatalogSettings = {
  isActive: boolean;
  whatsappMode: CatalogWhatsAppMode;
  customNumber: string;
};

export const defaultCatalogSettings: CatalogSettings = {
  isActive: true,
  whatsappMode: "store",
  customNumber: "",
};

export function normalizeWhatsAppDigits(value: string): string {
  let digits = value.replace(/\D/g, "");

  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }

  return digits;
}

export function resolveCatalogWhatsAppNumber(settings: CatalogSettings): string {
  const raw =
    settings.whatsappMode === "custom" ? settings.customNumber.trim() : storeProfile.phone;
  const digits = normalizeWhatsAppDigits(raw);

  return digits.length >= 9 ? raw : storeProfile.phone;
}

export function catalogWhatsAppUrl(settings: CatalogSettings, message?: string): string {
  const digits = normalizeWhatsAppDigits(resolveCatalogWhatsAppNumber(settings));
  const base = `https://wa.me/${digits}`;

  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

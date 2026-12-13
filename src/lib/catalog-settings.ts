import {
  defaultCatalogSettings,
  type CatalogSettings,
  type CatalogWhatsAppMode,
} from "../data/catalog-settings";
import { readStorage, writeStorage } from "./storage";

export const CATALOG_SETTINGS_STORAGE_KEY = "kasirpro:catalog-settings:v1";

type StoredCatalogSettings = {
  version: 1;
  settings: CatalogSettings;
};

function sanitizeSettings(raw: unknown): CatalogSettings {
  if (!raw || typeof raw !== "object") return defaultCatalogSettings;

  const candidate = raw as Partial<CatalogSettings>;
  const whatsappMode: CatalogWhatsAppMode =
    candidate.whatsappMode === "custom" ? "custom" : "store";

  return {
    isActive:
      typeof candidate.isActive === "boolean"
        ? candidate.isActive
        : defaultCatalogSettings.isActive,
    whatsappMode,
    customNumber:
      typeof candidate.customNumber === "string" ? candidate.customNumber : "",
  };
}

export function loadCatalogSettings(): CatalogSettings {
  const stored = readStorage<Partial<StoredCatalogSettings> | null>(
    CATALOG_SETTINGS_STORAGE_KEY,
    null,
  );

  if (!stored || stored.version !== 1) return defaultCatalogSettings;

  return sanitizeSettings(stored.settings);
}

export function saveCatalogSettings(settings: CatalogSettings): void {
  const payload: StoredCatalogSettings = { version: 1, settings };
  writeStorage(CATALOG_SETTINGS_STORAGE_KEY, payload);
}

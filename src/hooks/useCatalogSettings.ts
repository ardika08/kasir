import { useEffect, useState } from "react";
import {
  resolveCatalogWhatsAppNumber,
  type CatalogSettings,
} from "../data/catalog-settings";
import {
  loadCatalogSettings,
  saveCatalogSettings,
} from "../lib/catalog-settings";

export function useCatalogSettings() {
  const [settings, setSettings] = useState<CatalogSettings>(() =>
    loadCatalogSettings(),
  );

  useEffect(() => {
    saveCatalogSettings(settings);
  }, [settings]);

  return {
    settings,
    setSettings,
    isActive: settings.isActive,
    whatsappNumber: resolveCatalogWhatsAppNumber(settings),
  };
}

import { units as seedUnits, type UnitOption } from "../data/units";
import { readStorage, resolveStorageKey, usesSampleCatalogFallback, writeStorage } from "./storage";
import { stableUuidFromString } from "./uuid";

export const UNIT_STORAGE_KEY = "kasirpro:units:v1";
export const UNITS_CHANGED_EVENT = "kasirpro:units-changed";

type StoredUnits = {
  version: 1;
  units: UnitOption[];
};

export function createUnitId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return stableUuidFromString(`unit:${Date.now()}-${Math.random()}`);
}

export function loadUnits(): UnitOption[] {
  const stored = readStorage<Partial<StoredUnits> | null>(UNIT_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.units)) {
    return usesSampleCatalogFallback() ? seedUnits : [];
  }

  return stored.units.filter(
    (unit) =>
      unit !== null &&
      typeof unit === "object" &&
      typeof unit.id === "string" &&
      typeof unit.name === "string" &&
      typeof unit.abbreviation === "string",
  );
}

function notifyUnitsChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(UNITS_CHANGED_EVENT));
}

export function saveUnits(units: UnitOption[]): void {
  const payload: StoredUnits = { version: 1, units };
  writeStorage(UNIT_STORAGE_KEY, payload);
  notifyUnitsChanged();
}

export function subscribeUnits(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocal = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === resolveStorageKey(UNIT_STORAGE_KEY)) listener();
  };

  window.addEventListener(UNITS_CHANGED_EVENT, handleLocal);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(UNITS_CHANGED_EVENT, handleLocal);
    window.removeEventListener("storage", handleStorage);
  };
}

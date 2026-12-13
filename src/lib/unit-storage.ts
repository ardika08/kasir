import { units as seedUnits, type UnitOption } from "../data/units";
import { readStorage, writeStorage } from "./storage";

export const UNIT_STORAGE_KEY = "kasirpro:units:v1";

type StoredUnits = {
  version: 1;
  units: UnitOption[];
};

export function createUnitId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `unit-${crypto.randomUUID()}`;
  }

  return `unit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadUnits(): UnitOption[] {
  const stored = readStorage<Partial<StoredUnits> | null>(UNIT_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.units)) {
    return seedUnits;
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

export function saveUnits(units: UnitOption[]): void {
  const payload: StoredUnits = { version: 1, units };
  writeStorage(UNIT_STORAGE_KEY, payload);
}

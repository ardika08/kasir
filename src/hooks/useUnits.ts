import { useEffect, useState } from "react";
import type { UnitOption } from "../data/units";
import { resolveBackendUnitId } from "../lib/catalog";
import {
  createUnitId,
  loadUnits,
  saveUnits,
  subscribeUnits,
} from "../lib/unit-storage";
import { enqueueSyncItem } from "../lib/sync-queue";
import { triggerSync } from "../lib/sync-engine";

export type UnitFormValues = {
  name: string;
  abbreviation: string;
};

export function useUnits() {
  const [units, setUnits] = useState<UnitOption[]>(() => loadUnits());

  useEffect(
    () =>
      subscribeUnits(() => {
        setUnits((current) => {
          const next = loadUnits();
          return JSON.stringify(next) === JSON.stringify(current) ? current : next;
        });
      }),
    [],
  );

  const saveUnit = (values: UnitFormValues, unitId?: string): UnitOption => {
    const current = loadUnits();
    const existing = unitId ? current.find((unit) => unit.id === unitId) : undefined;
    const backendId = existing ? resolveBackendUnitId(existing.id) : undefined;

    const unit: UnitOption = {
      id: existing?.id ?? createUnitId(),
      name: values.name.trim(),
      abbreviation: values.abbreviation.trim().toLowerCase(),
      isDefault: existing?.isDefault ?? false,
    };

    const nextUnits = existing
      ? current.map((item) => (item.id === unit.id ? unit : item))
      : [...current, unit];
    saveUnits(nextUnits);

    enqueueSyncItem("unit_upsert", {
      unit: {
        id: unit.id,
        backendId: backendId ?? null,
        name: unit.name,
        abbreviation: unit.abbreviation,
        isDefault: Boolean(unit.isDefault),
      },
    });
    triggerSync();
    return unit;
  };

  const deleteUnit = (unitId: string) => {
    const current = loadUnits();
    const existing = current.find((unit) => unit.id === unitId);
    const backendId = resolveBackendUnitId(unitId);

    saveUnits(current.filter((unit) => unit.id !== unitId));
    enqueueSyncItem("unit_delete", {
      id: unitId,
      backendId,
      name: existing?.name ?? "",
      abbreviation: existing?.abbreviation ?? "",
    });
    triggerSync();
  };

  return { units, saveUnit, deleteUnit };
}

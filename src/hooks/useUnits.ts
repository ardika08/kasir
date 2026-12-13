import { useEffect, useState } from "react";
import type { UnitOption } from "../data/units";
import {
  createUnitId,
  loadUnits,
  saveUnits,
} from "../lib/unit-storage";

export type UnitFormValues = {
  name: string;
  abbreviation: string;
};

export function useUnits() {
  const [units, setUnits] = useState<UnitOption[]>(() => loadUnits());

  useEffect(() => {
    saveUnits(units);
  }, [units]);

  const saveUnit = (values: UnitFormValues, unitId?: string): UnitOption => {
    const existing = unitId ? units.find((unit) => unit.id === unitId) : undefined;

    const unit: UnitOption = {
      id: existing?.id ?? createUnitId(),
      name: values.name.trim(),
      abbreviation: values.abbreviation.trim().toLowerCase(),
      isDefault: existing?.isDefault ?? false,
    };

    setUnits((current) =>
      existing
        ? current.map((item) => (item.id === unit.id ? unit : item))
        : [...current, unit],
    );

    return unit;
  };

  const deleteUnit = (unitId: string) => {
    setUnits((current) => current.filter((unit) => unit.id !== unitId));
  };

  return { units, saveUnit, deleteUnit };
}

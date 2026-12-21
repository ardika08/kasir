import { useEffect, useState } from "react";
import type { Supplier } from "../data/suppliers";
import { resolveBackendSupplierId } from "../lib/catalog";
import {
  createSupplierId,
  loadSuppliers,
  saveSuppliers,
  subscribeSuppliers,
} from "../lib/supplier-storage";
import { enqueueSyncItem } from "../lib/sync-queue";
import { triggerSync } from "../lib/sync-engine";

export type SupplierFormValues = {
  name: string;
  contact: string;
  notes: string;
};

export function useSuppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => loadSuppliers());

  useEffect(
    () =>
      subscribeSuppliers(() => {
        setSuppliers((current) => {
          const next = loadSuppliers();
          return JSON.stringify(next) === JSON.stringify(current) ? current : next;
        });
      }),
    [],
  );

  const saveSupplier = (values: SupplierFormValues, supplierId?: string): Supplier => {
    const current = loadSuppliers();
    const existing = supplierId
      ? current.find((supplier) => supplier.id === supplierId)
      : undefined;
    const backendId = existing ? resolveBackendSupplierId(existing.id) : undefined;

    const supplier: Supplier = {
      id: existing?.id ?? createSupplierId(),
      name: values.name.trim(),
      contact: values.contact.trim(),
      notes: values.notes.trim(),
      isDefault: existing?.isDefault ?? false,
    };

    const nextSuppliers = existing
      ? current.map((item) => (item.id === supplier.id ? supplier : item))
      : [supplier, ...current];
    saveSuppliers(nextSuppliers);

    enqueueSyncItem("supplier_upsert", {
      supplier: {
        id: supplier.id,
        backendId: backendId ?? null,
        name: supplier.name,
        contact: supplier.contact,
        notes: supplier.notes,
      },
    });
    triggerSync();
    return supplier;
  };

  const deleteSupplier = (supplierId: string) => {
    const current = loadSuppliers();
    const existing = current.find((supplier) => supplier.id === supplierId);
    const backendId = resolveBackendSupplierId(supplierId);

    saveSuppliers(current.filter((supplier) => supplier.id !== supplierId));
    enqueueSyncItem("supplier_delete", {
      id: supplierId,
      backendId,
      name: existing?.name ?? "",
    });
    triggerSync();
  };

  return { suppliers, saveSupplier, deleteSupplier };
}

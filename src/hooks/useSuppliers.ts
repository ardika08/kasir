import { useEffect, useState } from "react";
import type { Supplier } from "../data/suppliers";
import {
  createSupplierId,
  loadSuppliers,
  saveSuppliers,
} from "../lib/supplier-storage";

export type SupplierFormValues = {
  name: string;
  contact: string;
  notes: string;
};

export function useSuppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => loadSuppliers());

  useEffect(() => {
    saveSuppliers(suppliers);
  }, [suppliers]);

  const saveSupplier = (values: SupplierFormValues, supplierId?: string): Supplier => {
    const existing = supplierId
      ? suppliers.find((supplier) => supplier.id === supplierId)
      : undefined;

    const supplier: Supplier = {
      id: existing?.id ?? createSupplierId(),
      name: values.name.trim(),
      contact: values.contact.trim(),
      notes: values.notes.trim(),
      isDefault: existing?.isDefault ?? false,
    };

    setSuppliers((current) =>
      existing
        ? current.map((item) => (item.id === supplier.id ? supplier : item))
        : [supplier, ...current],
    );

    return supplier;
  };

  const deleteSupplier = (supplierId: string) => {
    setSuppliers((current) => current.filter((supplier) => supplier.id !== supplierId));
  };

  return { suppliers, saveSupplier, deleteSupplier };
}

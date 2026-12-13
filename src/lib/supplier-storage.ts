import { suppliers as seedSuppliers, type Supplier } from "../data/suppliers";
import { readStorage, writeStorage } from "./storage";

export const SUPPLIER_STORAGE_KEY = "kasirpro:suppliers:v1";

type StoredSuppliers = {
  version: 1;
  suppliers: Supplier[];
};

export function createSupplierId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `sup-${crypto.randomUUID()}`;
  }

  return `sup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadSuppliers(): Supplier[] {
  const stored = readStorage<Partial<StoredSuppliers> | null>(SUPPLIER_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.suppliers)) {
    return seedSuppliers;
  }

  return stored.suppliers.filter(
    (supplier) =>
      supplier !== null &&
      typeof supplier === "object" &&
      typeof supplier.id === "string" &&
      typeof supplier.name === "string",
  );
}

export function saveSuppliers(supplierList: Supplier[]): void {
  const payload: StoredSuppliers = { version: 1, suppliers: supplierList };
  writeStorage(SUPPLIER_STORAGE_KEY, payload);
}

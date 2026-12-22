import { suppliers as seedSuppliers, type Supplier } from "../data/suppliers";
import { readStorage, resolveStorageKey, usesSampleCatalogFallback, writeStorage } from "./storage";
import { stableUuidFromString } from "./uuid";

export const SUPPLIER_STORAGE_KEY = "kasirpro:suppliers:v1";
export const SUPPLIERS_CHANGED_EVENT = "kasirpro:suppliers-changed";

type StoredSuppliers = {
  version: 1;
  suppliers: Supplier[];
};

export function createSupplierId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return stableUuidFromString(`supplier:${Date.now()}-${Math.random()}`);
}

export function loadSuppliers(): Supplier[] {
  const stored = readStorage<Partial<StoredSuppliers> | null>(SUPPLIER_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.suppliers)) {
    return usesSampleCatalogFallback() ? seedSuppliers : [];
  }

  return stored.suppliers.filter(
    (supplier) =>
      supplier !== null &&
      typeof supplier === "object" &&
      typeof supplier.id === "string" &&
      typeof supplier.name === "string",
  );
}

function notifySuppliersChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SUPPLIERS_CHANGED_EVENT));
}

export function saveSuppliers(supplierList: Supplier[]): void {
  const payload: StoredSuppliers = { version: 1, suppliers: supplierList };
  writeStorage(SUPPLIER_STORAGE_KEY, payload);
  notifySuppliersChanged();
}

export function subscribeSuppliers(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocal = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === resolveStorageKey(SUPPLIER_STORAGE_KEY)) listener();
  };

  window.addEventListener(SUPPLIERS_CHANGED_EVENT, handleLocal);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(SUPPLIERS_CHANGED_EVENT, handleLocal);
    window.removeEventListener("storage", handleStorage);
  };
}

import type { LineDiscount } from "./cart";
import { readStorage, removeStorage, writeStorage } from "./storage";

export const OPEN_BILLS_STORAGE_KEY = "kasirpro:open-bills:v1";
export const ACTIVE_OPEN_BILL_KEY = "kasirpro:active-open-bill:v1";

export type StoredOpenBillItem = {
  productId: string;
  qty: number;
  discount?: LineDiscount;
};

export type StoredOpenBill = {
  id: string;
  customerName: string;
  createdAt: string;
  items: StoredOpenBillItem[];
  orderDiscount?: LineDiscount;
  total: number;
  itemCount: number;
};

type StoredOpenBills = {
  version: 1;
  bills: StoredOpenBill[];
};

export function createOpenBillId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `bill-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadOpenBills(): StoredOpenBill[] {
  const stored = readStorage<Partial<StoredOpenBills> | null>(OPEN_BILLS_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.bills)) {
    return [];
  }

  return stored.bills.filter(
    (bill) =>
      typeof bill?.id === "string" &&
      typeof bill?.createdAt === "string" &&
      Array.isArray(bill?.items),
  );
}

export function saveOpenBills(bills: StoredOpenBill[]): void {
  const payload: StoredOpenBills = { version: 1, bills };
  writeStorage(OPEN_BILLS_STORAGE_KEY, payload);
}

export function addOpenBill(bill: StoredOpenBill): StoredOpenBill[] {
  const bills = [bill, ...loadOpenBills()];
  saveOpenBills(bills);
  return bills;
}

export function updateOpenBill(id: string, patch: Partial<StoredOpenBill>): StoredOpenBill[] {
  const bills = loadOpenBills().map((bill) =>
    bill.id === id ? { ...bill, ...patch } : bill,
  );
  saveOpenBills(bills);
  return bills;
}

export function removeOpenBill(id: string): StoredOpenBill[] {
  const bills = loadOpenBills().filter((bill) => bill.id !== id);
  saveOpenBills(bills);
  return bills;
}

export function setActiveOpenBill(id: string | null): void {
  if (id) {
    writeStorage(ACTIVE_OPEN_BILL_KEY, id);
  } else {
    removeStorage(ACTIVE_OPEN_BILL_KEY);
  }
}

export function getActiveOpenBillId(): string | null {
  const value = readStorage<unknown>(ACTIVE_OPEN_BILL_KEY, null);
  return typeof value === "string" && value.length > 0 ? value : null;
}

import {
  mockCatalogOrders,
  type CatalogOrder,
  type CatalogOrderItem,
  type CatalogOrderStatus,
} from "../data/catalog-orders";
import { readStorage, writeStorage } from "./storage";

export const CATALOG_ORDERS_STORAGE_KEY = "kasirpro:catalog-orders:v1";

type StoredCatalogOrders = {
  version: 1;
  orders: CatalogOrder[];
};

export type NewCatalogOrder = {
  buyerName: string;
  buyerPhone: string;
  items: CatalogOrderItem[];
  total: number;
  notes: string | null;
  source?: CatalogOrder["source"];
};

export function loadCatalogOrders(): CatalogOrder[] {
  const stored = readStorage<Partial<StoredCatalogOrders> | null>(
    CATALOG_ORDERS_STORAGE_KEY,
    null,
  );

  if (!stored || stored.version !== 1 || !Array.isArray(stored.orders)) {
    return mockCatalogOrders;
  }

  return stored.orders.filter(
    (order) =>
      order !== null &&
      typeof order === "object" &&
      typeof order.id === "string" &&
      typeof order.buyerName === "string" &&
      Array.isArray(order.items),
  );
}

export function saveCatalogOrders(orders: CatalogOrder[]): void {
  const payload: StoredCatalogOrders = { version: 1, orders };
  writeStorage(CATALOG_ORDERS_STORAGE_KEY, payload);
}

export function addCatalogOrder(input: NewCatalogOrder): CatalogOrder {
  const order: CatalogOrder = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    buyerName: input.buyerName,
    buyerPhone: input.buyerPhone,
    items: input.items,
    total: input.total,
    notes: input.notes,
    createdAt: new Date().toISOString(),
    status: "new",
    source: input.source ?? "catalog",
  };

  saveCatalogOrders([order, ...loadCatalogOrders()]);
  return order;
}

export function updateCatalogOrderStatus(
  orderId: string,
  status: CatalogOrderStatus,
): CatalogOrder[] {
  const orders = loadCatalogOrders().map((order) =>
    order.id === orderId ? { ...order, status } : order,
  );

  saveCatalogOrders(orders);
  return orders;
}

export function getCatalogOrder(orderId: string): CatalogOrder | null {
  return loadCatalogOrders().find((order) => order.id === orderId) ?? null;
}

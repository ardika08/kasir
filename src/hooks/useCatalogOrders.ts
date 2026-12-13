import { useEffect, useState } from "react";
import type { CatalogOrder } from "../data/catalog-orders";
import { loadCatalogOrders, saveCatalogOrders } from "../lib/catalog-orders";

export function useCatalogOrders() {
  const [orders, setOrders] = useState<CatalogOrder[]>(() => loadCatalogOrders());

  useEffect(() => {
    saveCatalogOrders(orders);
  }, [orders]);

  return { orders, setOrders };
}

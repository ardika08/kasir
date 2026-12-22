import { useSyncExternalStore } from "react";
import { loadOpenBills, subscribeOpenBills } from "../lib/open-bills";

const getOpenBillCount = () => loadOpenBills().length;

/** Jumlah Open Bill tersimpan; ikut berubah saat bill disimpan, dilanjutkan, atau dihapus. */
export function useOpenBillCount(): number {
  return useSyncExternalStore(subscribeOpenBills, getOpenBillCount, () => 0);
}

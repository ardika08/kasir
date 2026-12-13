import type { MockTransaction, MockTransactionItem } from "../data/transactions";

export function itemDiscountAmount(item: MockTransactionItem): number {
  if (!item.discount) return 0;

  const gross = item.qty * item.unitPrice;

  return item.discount.type === "percent"
    ? Math.round((gross * item.discount.value) / 100)
    : Math.min(item.discount.value, gross);
}

export function transactionItemCount(transaction: MockTransaction): number {
  return transaction.items.reduce((total, item) => total + item.qty, 0);
}

import type { MockTransaction, MockTransactionItem } from "../data/transactions";

const NUMBER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Nomor transaksi pendek yang mudah dibaca (mis. TRX-K7M2QP).
 * Dibuat sekali saat transaksi dicatat lalu disimpan bersama transaksinya.
 */
/** UUID idempoten untuk transaksi yang dikirim ke backend sync. */
export function createTransactionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function createTransactionNumber(): string {
  let suffix = "";

  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    suffix = Array.from(bytes, (byte) => NUMBER_ALPHABET[byte % NUMBER_ALPHABET.length]).join("");
  } else {
    suffix = Array.from(
      { length: 6 },
      () => NUMBER_ALPHABET[Math.floor(Math.random() * NUMBER_ALPHABET.length)],
    ).join("");
  }

  return `TRX-${suffix}`;
}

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

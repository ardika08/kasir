import type { Product } from "../data/mock";
import { readStorage, writeStorage } from "./storage";

export const CART_STORAGE_KEY = "kasirpro:cart:v1";

export type DiscountType = "nominal" | "percent";

export type LineDiscount = {
  type: DiscountType;
  value: number;
};

export type CartLine = {
  product: Product;
  qty: number;
  discount?: LineDiscount;
};

type StoredCartItem = {
  productId: string;
  qty: number;
  discount?: LineDiscount;
};

type StoredCart = {
  version: 1;
  updatedAt: string;
  items: StoredCartItem[];
  orderDiscount?: LineDiscount;
};

export type CartState = {
  lines: CartLine[];
  orderDiscount: LineDiscount | null;
};

export function lineGross(line: CartLine): number {
  return line.product.price * line.qty;
}

export function calculateDiscountAmount(gross: number, discount?: LineDiscount | null): number {
  if (!discount || gross <= 0) return 0;

  const value = Number(discount.value);
  if (!Number.isFinite(value) || value <= 0) return 0;

  const raw =
    discount.type === "percent" ? (gross * Math.min(value, 100)) / 100 : Math.min(value, gross);

  return Math.min(Math.round(raw), gross);
}

export function lineDiscountAmount(line: CartLine): number {
  return calculateDiscountAmount(lineGross(line), line.discount);
}

export function lineNet(line: CartLine): number {
  return lineGross(line) - lineDiscountAmount(line);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + lineGross(line), 0);
}

export function cartDiscountTotal(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + lineDiscountAmount(line), 0);
}

export function cartTotal(lines: CartLine[]): number {
  return cartSubtotal(lines) - cartDiscountTotal(lines);
}

export function cartItemCount(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + line.qty, 0);
}

export function calculateOrderDiscountAmount(
  lines: CartLine[],
  discount?: LineDiscount | null,
): number {
  return calculateDiscountAmount(cartTotal(lines), discount);
}

export function cartGrandTotal(lines: CartLine[], discount?: LineDiscount | null): number {
  return cartTotal(lines) - calculateOrderDiscountAmount(lines, discount);
}

function sanitizeDiscount(raw: unknown, gross: number): LineDiscount | undefined {
  if (!raw || typeof raw !== "object") return undefined;

  const candidate = raw as Partial<LineDiscount>;
  const value = Number(candidate.value);

  if (
    (candidate.type !== "nominal" && candidate.type !== "percent") ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return undefined;
  }

  if (candidate.type === "percent") {
    return { type: "percent", value: Math.min(value, 100) };
  }

  const nominal = Math.min(Math.round(value), gross);
  return nominal > 0 ? { type: "nominal", value: nominal } : undefined;
}

export function loadCartState(products: Product[]): CartState {
  const stored = readStorage<Partial<StoredCart> | null>(CART_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.items)) {
    return { lines: [], orderDiscount: null };
  }

  const productMap = new Map(products.map((product) => [product.id, product]));

  const lines = stored.items.flatMap((item): CartLine[] => {
    const product = productMap.get(item.productId);
    const parsedQty = Math.trunc(Number(item.qty));

    if (!product || product.stock <= 0 || !Number.isFinite(parsedQty) || parsedQty < 1) {
      return [];
    }

    const qty = Math.min(parsedQty, product.stock);
    const gross = product.price * qty;
    const discount = sanitizeDiscount(item.discount, gross);

    return [discount ? { product, qty, discount } : { product, qty }];
  });

  const base = cartTotal(lines);
  const orderDiscount = sanitizeDiscount(stored.orderDiscount, base) ?? null;

  return { lines, orderDiscount };
}

export function saveCart(lines: CartLine[], orderDiscount?: LineDiscount | null): void {
  const payload: StoredCart = {
    version: 1,
    updatedAt: new Date().toISOString(),
    items: lines.map((line) => ({
      productId: line.product.id,
      qty: line.qty,
      ...(line.discount ? { discount: line.discount } : {}),
    })),
    ...(orderDiscount ? { orderDiscount } : {}),
  };

  writeStorage(CART_STORAGE_KEY, payload);
}

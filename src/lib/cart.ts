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

/** Satuan timbang/takar boleh dijual pecahan (mis. 0,5 kg telur). */
export function allowsDecimalQty(unit: string): boolean {
  return ["kg", "liter", "l", "ons", "gram", "g"].includes(unit.trim().toLowerCase());
}

/** Rapikan qty: pecahan 2 desimal untuk satuan timbang, bilangan bulat untuk lainnya. */
export function normalizeQty(qty: number, unit: string): number {
  if (!Number.isFinite(qty)) return 0;
  return allowsDecimalQty(unit) ? Math.round(qty * 100) / 100 : Math.trunc(qty);
}

/**
 * Langkah tombol "−" baris pesanan: 1 bila qty > 1; untuk satuan pecahan
 * (kg/liter/ons/gram) saat qty ≤ 1 turun 0,5 agar 1 kg → 0,5 kg tidak langsung
 * menghapus baris.
 */
export function qtyDecreaseStep(qty: number, unit: string): number {
  return allowsDecimalQty(unit) && qty <= 1 ? 0.5 : 1;
}

/** True bila tombol "−" berikutnya menghapus baris (qty sudah di langkah terkecil). */
export function isMinQty(qty: number, unit: string): boolean {
  return qty <= qtyDecreaseStep(qty, unit);
}

/**
 * Pecah ketikan angka Indonesia menjadi nilai + penanda pecahan.
 * "." = pemisah ribuan ("1.000"), "," = pemisah desimal ("1,5"); toleransi
 * "." desimal gaya Inggris ("1.5") hanya bila bukan pola ribuan.
 */
function parseIndonesianNumber(value: string): { value: number; fractional: boolean } {
  const trimmed = value.trim();
  if (!trimmed) return { value: 0, fractional: false };

  if (trimmed.includes(",")) {
    const num = Number(trimmed.replace(/\./g, "").replace(",", "."));
    return {
      value: Number.isFinite(num) ? num : 0,
      fractional: Number.isFinite(num) && !Number.isInteger(num),
    };
  }

  const groups = trimmed.split(".");
  const isThousands =
    groups.length > 1 && groups.slice(1).every((group) => group.length === 3);
  const normalized = isThousands ? trimmed.replace(/\./g, "") : trimmed;
  const num = Number(normalized);
  return {
    value: Number.isFinite(num) ? num : 0,
    fractional: Number.isFinite(num) && !Number.isInteger(num),
  };
}

/** True bila ketikan memuat pecahan yang tidak sah untuk satuan bulat (pcs dll.). */
export function isRejectedFraction(raw: string, unit: string): boolean {
  if (allowsDecimalQty(unit)) return false;
  const parsed = parseIndonesianNumber(raw);
  return parsed.value > 0 && parsed.fractional;
}

/**
 * Baca qty ketikan: koma Indonesia, titik desimal tunggal, atau pemisah ribuan.
 * Satuan bulat menerima pemisah ribuan ("1.000"); pecahan ("1,5"/"1.5") ditolak
 * di UI lewat {@link isRejectedFraction} agar tidak diam-diam dibulatkan.
 */
export function parseQtyInput(raw: string, unit: string): number {
  const value = raw.trim();
  if (!value) return 0;

  if (allowsDecimalQty(unit)) {
    const normalized = value.includes(",")
      ? value.replace(/\./g, "").replace(",", ".")
      : (value.match(/\./g)?.length ?? 0) === 1
        ? value
        : value.replace(/\./g, "");
    return normalizeQty(Number(normalized), unit);
  }

  return normalizeQty(parseIndonesianNumber(value).value, unit);
}

export function lineGross(line: CartLine): number {
  // Qty pecahan (0,33 kg) bisa menghasilkan sen; Rupiah selalu dibulatkan.
  return Math.round(line.product.price * line.qty);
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

/** Jumlah barang: satuan timbang (0,5 kg telur) dihitung 1 barang, bukan pecahan. */
export function cartItemCount(lines: CartLine[]): number {
  return lines.reduce(
    (total, line) => total + (allowsDecimalQty(line.product.unit) ? 1 : line.qty),
    0,
  );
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
    const parsedQty = product ? normalizeQty(Number(item.qty), product.unit) : 0;

    if (!product || product.stock <= 0 || !Number.isFinite(parsedQty) || parsedQty <= 0) {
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

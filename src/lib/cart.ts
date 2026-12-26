import type { SelectedModifier } from "../data/modifiers";
import type { Product } from "../data/mock";
import { lineKeyFor, modifiersTotal, sanitizeModifiers } from "./modifiers";
import { readStorage, removeStorage, writeStorage } from "./storage";

/** v2: baris menyimpan snapshot pilihan (topping). v1 dibaca sekali lalu dihapus. */
export const CART_STORAGE_KEY = "kasirpro:cart:v2";
const LEGACY_CART_STORAGE_KEY = "kasirpro:cart:v1";

export type DiscountType = "nominal" | "percent";

export type LineDiscount = {
  type: DiscountType;
  value: number;
};

export type CartLine = {
  product: Product;
  qty: number;
  discount?: LineDiscount;
  /** Snapshot pilihan (topping); kosong/absen = produk tanpa pilihan. */
  modifiers?: SelectedModifier[];
  /**
   * Harga dasar `product.price` adalah snapshot Open Bill (bukan harga katalog
   * terkini) dan harus dipertahankan saat keranjang dimuat ulang.
   */
  priceLocked?: boolean;
};

type StoredCartItem = {
  productId: string;
  qty: number;
  discount?: LineDiscount;
  modifiers?: SelectedModifier[];
  /** Harga dasar terkunci (snapshot Open Bill). */
  lockedPrice?: number;
};

type StoredCart = {
  version: 1 | 2;
  updatedAt: string;
  items: StoredCartItem[];
  orderDiscount?: LineDiscount;
};

/** Identitas baris: produk + tanda tangan opsi terurut. */
export function cartLineKey(line: Pick<CartLine, "product" | "modifiers">): string {
  return lineKeyFor(line.product.id, line.modifiers);
}

/** Harga efektif per unit = harga dasar + total pilihan. */
export function lineUnitPrice(line: Pick<CartLine, "product" | "modifiers">): number {
  return line.product.price + modifiersTotal(line.modifiers);
}

/** Total qty produk ini di semua baris (stok dicek terhadap jumlah ini). */
export function productQtyInLines(lines: CartLine[], productId: string, exceptKey?: string): number {
  return lines.reduce(
    (sum, line) =>
      line.product.id === productId && (exceptKey === undefined || cartLineKey(line) !== exceptKey)
        ? sum + line.qty
        : sum,
    0,
  );
}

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
  return Math.round(lineUnitPrice(line) * line.qty);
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

function readStoredCart(): Partial<StoredCart> | null {
  const stored = readStorage<Partial<StoredCart> | null>(CART_STORAGE_KEY, null);
  if (stored && stored.version === 2 && Array.isArray(stored.items)) return stored;

  // Migrasi v1 → v2: baris lama = tanpa pilihan.
  const legacy = readStorage<Partial<StoredCart> | null>(LEGACY_CART_STORAGE_KEY, null);
  if (legacy && legacy.version === 1 && Array.isArray(legacy.items)) return legacy;
  return null;
}

export function loadCartState(products: Product[]): CartState {
  const stored = readStoredCart();

  if (!stored || !Array.isArray(stored.items)) {
    return { lines: [], orderDiscount: null };
  }

  const productMap = new Map(products.map((product) => [product.id, product]));
  const used = new Map<string, number>();
  const lines: CartLine[] = [];

  for (const item of stored.items) {
    if (!item || typeof item.productId !== "string") continue;
    const product = productMap.get(item.productId);
    const parsedQty = product ? normalizeQty(Number(item.qty), product.unit) : 0;

    if (!product || product.stock <= 0 || !Number.isFinite(parsedQty) || parsedQty <= 0) {
      continue;
    }

    // Snapshot pilihan dipertahankan apa adanya (nama & harga saat dipilih), walau
    // opsinya sudah dihapus/habis: data di perangkat adalah kebenaran.
    const modifiers = sanitizeModifiers(item.modifiers);
    const remaining = product.stock - (used.get(product.id) ?? 0);
    const qty = normalizeQty(Math.min(parsedQty, remaining), product.unit);
    if (qty <= 0) continue;
    used.set(product.id, (used.get(product.id) ?? 0) + qty);

    const lockedPrice = Number(item.lockedPrice);
    const priced =
      item.lockedPrice !== undefined && Number.isFinite(lockedPrice) && lockedPrice >= 0
        ? { product: { ...product, price: lockedPrice }, priceLocked: true as const }
        : { product };
    const base: CartLine = modifiers.length > 0 ? { ...priced, qty, modifiers } : { ...priced, qty };
    const existing = lines.find((line) => cartLineKey(line) === cartLineKey(base));
    if (existing) {
      existing.qty = normalizeQty(existing.qty + qty, product.unit);
      continue;
    }
    const discount = sanitizeDiscount(item.discount, lineGross(base));
    lines.push(discount ? { ...base, discount } : base);
  }

  const baseTotal = cartTotal(lines);
  const orderDiscount = sanitizeDiscount(stored.orderDiscount, baseTotal) ?? null;

  return { lines, orderDiscount };
}

export function saveCart(lines: CartLine[], orderDiscount?: LineDiscount | null): void {
  const payload: StoredCart = {
    version: 2,
    updatedAt: new Date().toISOString(),
    items: lines.map((line) => ({
      productId: line.product.id,
      qty: line.qty,
      ...(line.discount ? { discount: line.discount } : {}),
      ...(line.modifiers && line.modifiers.length > 0 ? { modifiers: line.modifiers } : {}),
      ...(line.priceLocked ? { lockedPrice: line.product.price } : {}),
    })),
    ...(orderDiscount ? { orderDiscount } : {}),
  };

  writeStorage(CART_STORAGE_KEY, payload);
  removeStorage(LEGACY_CART_STORAGE_KEY);
}

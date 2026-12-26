import { useEffect, useState } from "react";
import type { SelectedModifier } from "../data/modifiers";
import type { Product } from "../data/mock";
import {
  calculateOrderDiscountAmount,
  cartDiscountTotal,
  cartItemCount,
  cartLineKey,
  cartSubtotal,
  cartTotal,
  loadCartState,
  lineGross,
  normalizeQty,
  productQtyInLines,
  qtyDecreaseStep,
  saveCart,
  type CartLine,
  type LineDiscount,
} from "../lib/cart";
import { lineKeyFor } from "../lib/modifiers";

function clampLineDiscount(line: CartLine): CartLine {
  if (!line.discount) return line;

  if (line.discount.type === "percent") {
    return {
      ...line,
      discount: { ...line.discount, value: Math.min(line.discount.value, 100) },
    };
  }

  const gross = lineGross(line);
  return {
    ...line,
    discount: { ...line.discount, value: Math.min(line.discount.value, gross) },
  };
}

function withModifiers(line: CartLine, modifiers: SelectedModifier[] | undefined): CartLine {
  if (modifiers && modifiers.length > 0) return { ...line, modifiers };
  const { modifiers: _drop, ...rest } = line;
  void _drop;
  return rest;
}

/**
 * Keranjang kasir. Identitas baris = produk + tanda tangan pilihan (lineKey);
 * produk tanpa pilihan memakai id produk saja sehingga perilaku lama tetap.
 * Stok selalu dicek terhadap total qty semua baris produk yang sama.
 */
export function useCart(products: Product[]) {
  const [initial] = useState(() => loadCartState(products));
  const [lines, setLines] = useState<CartLine[]>(initial.lines);
  const [orderDiscount, setOrderDiscount] = useState<LineDiscount | null>(
    initial.orderDiscount,
  );

  useEffect(() => {
    saveCart(lines, orderDiscount);
  }, [lines, orderDiscount]);

  useEffect(() => {
    setOrderDiscount((current) => {
      if (!current) return current;

      const base = cartTotal(lines);
      if (base <= 0) return null;

      if (current.type === "percent") {
        return current.value > 100 ? { ...current, value: 100 } : current;
      }

      return current.value > base ? { ...current, value: base } : current;
    });
  }, [lines]);

  /** Total qty produk di semua baris (badge kartu & cek stok). */
  const getQuantity = (productId: string) => productQtyInLines(lines, productId);

  const getLine = (lineKey: string) => lines.find((line) => cartLineKey(line) === lineKey);

  /**
   * Tambah produk; `amount` > 1 dari pengali pencarian (mis. "24*kopi") atau
   * stepper panel pilihan. Kombinasi pilihan sama digabung. Dibatasi stok.
   */
  const addProduct = (product: Product, amount = 1, modifiers?: SelectedModifier[]) => {
    if (product.stock <= 0) return;
    const step = normalizeQty(amount, product.unit);
    if (step <= 0) return;
    const key = lineKeyFor(product.id, modifiers);

    setLines((current) => {
      const room = product.stock - productQtyInLines(current, product.id);
      if (room <= 0) return current;
      const added = normalizeQty(Math.min(step, room), product.unit);
      if (added <= 0) return current;
      const existing = current.find((line) => cartLineKey(line) === key);

      if (!existing) {
        return [...current, withModifiers({ product, qty: added }, modifiers)];
      }

      return current.map((line) =>
        cartLineKey(line) === key
          ? clampLineDiscount({ ...line, qty: normalizeQty(line.qty + added, product.unit) })
          : line,
      );
    });
  };

  /** Set qty langsung dari input; 0 atau kosong tidak menghapus (pakai tombol hapus). */
  const setQuantity = (lineKey: string, qty: number) => {
    setLines((current) =>
      current.map((line) => {
        if (cartLineKey(line) !== lineKey) return line;
        const next = normalizeQty(qty, line.product.unit);
        if (next <= 0) return line;
        const max = line.product.stock - productQtyInLines(current, line.product.id, lineKey);
        return clampLineDiscount({ ...line, qty: Math.max(0, Math.min(next, max)) || line.qty });
      }),
    );
  };

  const increaseQuantity = (lineKey: string) => {
    const target = getLine(lineKey);
    const total = target ? productQtyInLines(lines, target.product.id) : 0;
    const willClamp = Boolean(target && total < target.product.stock && total + 1 > target.product.stock);
    setLines((current) =>
      current.map((line) => {
        if (cartLineKey(line) !== lineKey) return line;
        const others = productQtyInLines(current, line.product.id, lineKey);
        const max = line.product.stock - others;
        if (line.qty >= max) return line;
        // Qty pecahan (mis. 23,5 kg dari stok 24) tidak boleh lewat stok saat +1.
        const next = Math.min(normalizeQty(line.qty + 1, line.product.unit), max);
        return clampLineDiscount({ ...line, qty: next });
      }),
    );
    return willClamp && target
      ? { name: target.product.name, stock: target.product.stock, unit: target.product.unit }
      : null;
  };

  const decreaseQuantity = (lineKey: string) => {
    setLines((current) =>
      current.flatMap((line) => {
        if (cartLineKey(line) !== lineKey) return [line];
        // Satuan pecahan turun 0,5 saat qty ≤ 1; baris baru dihapus bila hasilnya ≤ 0.
        const step = qtyDecreaseStep(line.qty, line.product.unit);
        const next = normalizeQty(line.qty - step, line.product.unit);
        if (next <= 0) return [];
        return [clampLineDiscount({ ...line, qty: next })];
      }),
    );
  };

  const removeLine = (lineKey: string) => {
    setLines((current) => current.filter((line) => cartLineKey(line) !== lineKey));
  };

  /**
   * Ubah pilihan & qty satu baris. Bila hasilnya sama dengan baris lain, keduanya
   * digabung (qty dijumlah, diskon baris tujuan dipertahankan).
   */
  /**
   * Ubah pilihan & qty sebuah baris. Bila hasilnya sama dengan baris lain, qty digabung
   * ke baris tujuan: diskon & harga baris tujuan dipertahankan, diskon baris yang diubah
   * dilepas. Mengembalikan info penggabungan (dari isi keranjang saat dipanggil) agar
   * pemanggil bisa memberi tahu kasir.
   */
  const updateLineModifiers = (
    lineKey: string,
    modifiers: SelectedModifier[],
    qty: number,
  ): { merged: boolean; droppedDiscount: boolean; priceChanged: boolean } => {
    const source = lines.find((line) => cartLineKey(line) === lineKey);
    const targetKey = source ? lineKeyFor(source.product.id, modifiers) : lineKey;
    const target =
      source && targetKey !== lineKey ? lines.find((line) => cartLineKey(line) === targetKey) : undefined;
    const info = {
      merged: Boolean(target),
      droppedDiscount: Boolean(target && source?.discount),
      priceChanged: Boolean(target && source && target.product.price !== source.product.price),
    };
    setLines((current) => {
      const index = current.findIndex((line) => cartLineKey(line) === lineKey);
      if (index === -1) return current;
      const line = current[index];
      const nextKey = lineKeyFor(line.product.id, modifiers);
      const max = line.product.stock - productQtyInLines(current, line.product.id, lineKey);
      const nextQty = normalizeQty(Math.min(qty, Math.max(0, max)), line.product.unit);
      if (nextQty <= 0) return current;

      if (nextKey !== lineKey) {
        const targetIndex = current.findIndex((candidate) => cartLineKey(candidate) === nextKey);
        if (targetIndex !== -1) {
          return current.flatMap((candidate, position) => {
            if (position === index) return [];
            if (position !== targetIndex) return [candidate];
            return [
              clampLineDiscount({
                ...candidate,
                qty: normalizeQty(candidate.qty + nextQty, candidate.product.unit),
              }),
            ];
          });
        }
      }

      const next = clampLineDiscount(withModifiers({ ...line, qty: nextQty }, modifiers));
      return current.map((candidate, position) => (position === index ? next : candidate));
    });
    return info;
  };

  /** Pulihkan seluruh isi keranjang (dipakai untuk undo kosongkan / hapus baris). */
  const restoreCart = (nextLines: CartLine[], nextOrderDiscount: LineDiscount | null) => {
    setLines(nextLines);
    setOrderDiscount(nextOrderDiscount);
  };

  const setLineDiscount = (lineKey: string, discount: LineDiscount | null) => {
    setLines((current) =>
      current.map((line) => {
        if (cartLineKey(line) !== lineKey) return line;
        if (!discount) {
          const { discount: _drop, ...rest } = line;
          void _drop;
          return rest;
        }
        return { ...line, discount };
      }),
    );
  };

  const clearCart = () => {
    setLines([]);
    setOrderDiscount(null);
  };

  const itemDiscountTotal = cartDiscountTotal(lines);
  const baseTotal = cartTotal(lines);
  const orderDiscountAmount = calculateOrderDiscountAmount(lines, orderDiscount);
  const total = baseTotal - orderDiscountAmount;

  return {
    lines,
    getQuantity,
    getLine,
    addProduct,
    increaseQuantity,
    decreaseQuantity,
    setQuantity,
    removeLine,
    updateLineModifiers,
    restoreCart,
    setLineDiscount,
    clearCart,
    orderDiscount,
    setOrderDiscount,
    subtotal: cartSubtotal(lines),
    discountTotal: itemDiscountTotal,
    orderDiscountAmount,
    baseTotal,
    total,
    itemCount: cartItemCount(lines),
  };
}

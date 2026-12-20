import { useEffect, useState } from "react";
import type { Product } from "../data/mock";
import {
  calculateOrderDiscountAmount,
  cartDiscountTotal,
  cartItemCount,
  cartSubtotal,
  cartTotal,
  loadCartState,
  lineGross,
  normalizeQty,
  qtyDecreaseStep,
  saveCart,
  type CartLine,
  type LineDiscount,
} from "../lib/cart";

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

  const getQuantity = (productId: string) =>
    lines.find((line) => line.product.id === productId)?.qty ?? 0;

  /** Tambah produk; `amount` > 1 dari pengali pencarian (mis. "24*kopi"). Dibatasi stok. */
  const addProduct = (product: Product, amount = 1) => {
    if (product.stock <= 0) return;
    const step = normalizeQty(amount, product.unit);
    if (step <= 0) return;

    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id);

      if (!existing) {
        return [...current, { product, qty: Math.min(step, product.stock) }];
      }

      if (existing.qty >= product.stock) {
        return current;
      }

      return current.map((line) =>
        line.product.id === product.id
          ? clampLineDiscount({ ...line, qty: Math.min(line.qty + step, product.stock) })
          : line,
      );
    });
  };

  /** Set qty langsung dari input; 0 atau kosong tidak menghapus (pakai tombol hapus). */
  const setQuantity = (productId: string, qty: number) => {
    setLines((current) =>
      current.map((line) => {
        if (line.product.id !== productId) return line;
        const next = normalizeQty(qty, line.product.unit);
        if (next <= 0) return line;
        return clampLineDiscount({ ...line, qty: Math.min(next, line.product.stock) });
      }),
    );
  };

  const increaseQuantity = (productId: string) => {
    const target = lines.find((line) => line.product.id === productId);
    const willClamp = Boolean(target && target.qty < target.product.stock && target.qty + 1 > target.product.stock);
    setLines((current) =>
      current.map((line) => {
        if (line.product.id !== productId) return line;
        if (line.qty >= line.product.stock) return line;
        // Qty pecahan (mis. 23,5 kg dari stok 24) tidak boleh lewat stok saat +1.
        const next = Math.min(normalizeQty(line.qty + 1, line.product.unit), line.product.stock);
        return clampLineDiscount({ ...line, qty: next });
      }),
    );
    return willClamp && target
      ? { name: target.product.name, stock: target.product.stock, unit: target.product.unit }
      : null;
  };

  const decreaseQuantity = (productId: string) => {
    setLines((current) =>
      current.flatMap((line) => {
        if (line.product.id !== productId) return [line];
        // Satuan pecahan turun 0,5 saat qty ≤ 1; baris baru dihapus bila hasilnya ≤ 0.
        const step = qtyDecreaseStep(line.qty, line.product.unit);
        const next = normalizeQty(line.qty - step, line.product.unit);
        if (next <= 0) return [];
        return [clampLineDiscount({ ...line, qty: next })];
      }),
    );
  };

  const removeLine = (productId: string) => {
    setLines((current) => current.filter((line) => line.product.id !== productId));
  };

  /** Pulihkan seluruh isi keranjang (dipakai untuk undo kosongkan / hapus baris). */
  const restoreCart = (nextLines: CartLine[], nextOrderDiscount: LineDiscount | null) => {
    setLines(nextLines);
    setOrderDiscount(nextOrderDiscount);
  };

  const setLineDiscount = (productId: string, discount: LineDiscount | null) => {
    setLines((current) =>
      current.map((line) => {
        if (line.product.id !== productId) return line;
        if (!discount) {
          return { product: line.product, qty: line.qty };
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
    addProduct,
    increaseQuantity,
    decreaseQuantity,
    setQuantity,
    removeLine,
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

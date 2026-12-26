import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps } from "react";
import type ModifierPicker from "../components/pos/ModifierPicker";
import type { Product } from "../data/mock";
import type { ModifierGroup, SelectedModifier } from "../data/modifiers";
import { cartLineKey, productQtyInLines, type CartLine } from "../lib/cart";
import { useOnlineStatus } from "../lib/hooks";
import { resolveProductGroups } from "../lib/modifiers";
import { useModifierGroups } from "./useModifierGroups";

type PickerState =
  | { mode: "add"; productId: string; amount: number; anchor: HTMLElement | null }
  | { mode: "edit"; lineKey: string; anchor: HTMLElement | null }
  | null;

type MergeInfo = { merged: boolean; droppedDiscount: boolean; priceChanged: boolean };

type Options = {
  /** Semua produk (data terkini) untuk membaca `modifierGroupIds`. */
  products: Product[];
  /** Produk yang boleh dijual (aktif, stok > 0) untuk mode tambah. */
  sellableProducts: Product[];
  lines: CartLine[];
  addProduct: (product: Product, amount: number, modifiers: SelectedModifier[]) => void;
  updateLineModifiers: (lineKey: string, modifiers: SelectedModifier[], qty: number) => MergeInfo;
  /** Panel dibuka tanpa kartu pemicu (cari/scan) lalu ditutup: kembalikan fokus ke pencarian. */
  onCloseWithoutAnchor?: () => void;
  /** Mode ubah digabung ke baris lain yang sama. */
  onMerged?: (info: MergeInfo, productName: string) => void;
};

export type ModifierPickerProps = ComponentProps<typeof ModifierPicker>;

/**
 * Alur panel Pilih Topping di Kasir: state buka/tutup (tambah baru atau ubah baris),
 * data panel dari state terkini, dan pengecekan cepat produk bergrup untuk grid.
 */
export function useModifierPickerFlow({
  products,
  sellableProducts,
  lines,
  addProduct,
  updateLineModifiers,
  onCloseWithoutAnchor,
  onMerged,
}: Options) {
  const { groups, setOptionAvailability } = useModifierGroups();
  const online = useOnlineStatus();
  const [picker, setPicker] = useState<PickerState>(null);

  const groupsById = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups]);
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);

  // Id produk yang punya minimal satu grup sah (masih ada & punya opsi): O(n) sekali
  // per perubahan data, lalu pengecekan per kartu O(1).
  const productsWithGroups = useMemo(() => {
    const ids = new Set<string>();
    for (const product of products) {
      if (product.modifierGroupIds?.some((id) => (groupsById.get(id)?.options.length ?? 0) > 0)) {
        ids.add(product.id);
      }
    }
    return ids;
  }, [products, groupsById]);

  const hasModifiers = useCallback(
    (product: Pick<Product, "id">) => productsWithGroups.has(product.id),
    [productsWithGroups],
  );

  const groupsFor = useCallback(
    (productId: string, fallback?: Product): ModifierGroup[] =>
      resolveProductGroups((productsById.get(productId) ?? fallback)?.modifierGroupIds, groups),
    [groups, productsById],
  );

  const openAdd = useCallback((productId: string, amount: number, anchor: HTMLElement | null) => {
    setPicker({ mode: "add", productId, amount, anchor });
  }, []);
  const openEdit = useCallback((lineKey: string, anchor: HTMLElement | null) => {
    setPicker({ mode: "edit", lineKey, anchor });
  }, []);

  const pickerRef = useRef(picker);
  pickerRef.current = picker;
  const onCloseWithoutAnchorRef = useRef(onCloseWithoutAnchor);
  onCloseWithoutAnchorRef.current = onCloseWithoutAnchor;

  const close = useCallback(() => {
    const current = pickerRef.current;
    if (current && current.mode === "add" && !current.anchor) onCloseWithoutAnchorRef.current?.();
    setPicker(null);
  }, []);

  // Data panel dari state terkini (stok & grup bisa berubah selama panel terbuka).
  const view = useMemo(() => {
    if (!picker) return null;
    if (picker.mode === "add") {
      const product = sellableProducts.find((candidate) => candidate.id === picker.productId);
      if (!product) return null;
      const productGroups = groupsFor(product.id, product);
      if (productGroups.length === 0) return null;
      return {
        key: `add-${product.id}`,
        mode: "add" as const,
        product,
        groups: productGroups,
        initialModifiers: undefined,
        initialQty: picker.amount,
        maxQty: product.stock - productQtyInLines(lines, product.id),
        anchor: picker.anchor,
      };
    }
    const line = lines.find((candidate) => cartLineKey(candidate) === picker.lineKey);
    if (!line) return null;
    return {
      key: `edit-${picker.lineKey}`,
      mode: "edit" as const,
      product: line.product,
      groups: groupsFor(line.product.id, line.product),
      initialModifiers: line.modifiers ?? [],
      initialQty: line.qty,
      maxQty: line.product.stock - productQtyInLines(lines, line.product.id, picker.lineKey),
      anchor: picker.anchor,
    };
  }, [picker, sellableProducts, groupsFor, lines]);

  // Baris/produk yang sedang dipilih hilang (mis. Urungkan/sinkron): tutup panel.
  useEffect(() => {
    if (picker && !view) setPicker(null);
  }, [picker, view]);

  const submit = (modifiers: SelectedModifier[], qty: number) => {
    if (!view) return;
    if (view.mode === "add") {
      addProduct(view.product, qty, modifiers);
    } else if (picker?.mode === "edit") {
      const info = updateLineModifiers(picker.lineKey, modifiers, qty);
      if (info.merged) onMerged?.(info, view.product.name);
    }
    close();
  };

  const pickerProps: ModifierPickerProps | null = view
    ? {
        productName: view.product.name,
        basePrice: view.product.price,
        unit: view.product.unit,
        groups: view.groups,
        initialModifiers: view.initialModifiers,
        initialQty: view.initialQty,
        maxQty: view.maxQty,
        anchor: view.anchor,
        submitLabel: view.mode === "edit" ? "Simpan Perubahan" : "Tambah ke Pesanan",
        availability: { online, onToggle: setOptionAvailability },
        onClose: close,
        onSubmit: submit,
      }
    : null;

  /** Key per sesi panel (produk/baris) agar state panel di-reset saat target berganti. */
  return { isOpen: picker !== null, hasModifiers, openAdd, openEdit, close, pickerProps, pickerKey: view?.key ?? "" };
}

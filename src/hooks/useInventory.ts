import { useEffect, useState } from "react";
import type { InventoryProduct } from "../data/inventory";
import {
  createInventoryProductId,
  generateSku,
  loadInventoryProducts,
  saveInventoryProducts,
  subscribeInventoryProducts,
} from "../lib/inventory-storage";

export type ProductFormValues = {
  name: string;
  sku: string;
  barcode: string;
  categoryId: string;
  unit: string;
  price: number;
  costPrice: number;
  stock: number;
  minStock: number;
  isActive: boolean;
  emoji: string;
  imageUrl?: string;
  supplierId?: string | null;
  supplierName?: string | null;
};

export function useInventory() {
  const [products, setProducts] = useState<InventoryProduct[]>(() => loadInventoryProducts());

  useEffect(() => {
    saveInventoryProducts(products);
  }, [products]);

  useEffect(
    () =>
      subscribeInventoryProducts(() => {
        setProducts((current) => {
          const next = loadInventoryProducts();
          return JSON.stringify(next) === JSON.stringify(current) ? current : next;
        });
      }),
    [],
  );

  const saveProduct = (values: ProductFormValues, productId?: string): InventoryProduct => {
    const existing = productId
      ? products.find((product) => product.id === productId)
      : undefined;

    const product: InventoryProduct = {
      id: existing?.id ?? createInventoryProductId(),
      name: values.name.trim(),
      sku: values.sku.trim() || existing?.sku || generateSku(values.categoryId),
      barcode: values.barcode.trim() || existing?.barcode || "",
      categoryId: values.categoryId,
      unit: values.unit,
      price: Math.max(0, Math.round(values.price)),
      costPrice: Math.max(0, Math.round(values.costPrice)),
      stock: Math.max(0, Math.round(values.stock)),
      minStock: Math.max(0, Math.round(values.minStock)),
      isActive: values.isActive,
      emoji: values.emoji || existing?.emoji || "📦",
      tint: existing?.tint ?? "from-slate-100 to-slate-50",
      sold30d: existing?.sold30d ?? 0,
      supplierId: values.supplierId ?? null,
      supplierName: values.supplierName ?? null,
      imageUrl: values.imageUrl || undefined,
    };

    setProducts((current) =>
      existing
        ? current.map((item) => (item.id === product.id ? product : item))
        : [product, ...current],
    );

    return product;
  };

  const deleteProduct = (productId: string) => {
    setProducts((current) => current.filter((product) => product.id !== productId));
  };

  return { products, saveProduct, deleteProduct };
}

import { useEffect, useState } from "react";
import type { InventoryProduct } from "../data/inventory";
import {
  createInventoryProductId,
  generateSku,
  loadInventoryProducts,
  saveInventoryProducts,
  subscribeInventoryProducts,
} from "../lib/inventory-storage";
import { resolveBackendProductId } from "../lib/catalog";
import { enqueueSyncItem } from "../lib/sync-queue";
import { triggerSync } from "../lib/sync-engine";
import { loadUnits } from "../lib/unit-storage";
import { loadCategories } from "../lib/category-storage";

export type ProductStockMovementInput = {
  type: "restock" | "adjustment";
  /** restock selalu positif; adjustment boleh negatif (stok keluar). */
  quantity: number;
  notes?: string;
};

export type ProductFormValues = {
  name: string;
  sku: string;
  barcode: string;
  categoryId: string;
  unitId: string;
  unit: string;
  price: number;
  costPrice: number;
  stock: number;
  minStock: number;
  isActive: boolean;
  emoji: string;
  supplierId?: string | null;
  supplierName?: string | null;
  stockMovement?: ProductStockMovementInput | null;
  /** Grup pilihan (topping), urut sesuai urutan di produk. Absen = tidak diubah. */
  modifierGroupIds?: string[];
};

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function createMovementId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `mov-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useInventory() {
  const [products, setProducts] = useState<InventoryProduct[]>(() => loadInventoryProducts());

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
    const current = loadInventoryProducts();
    const existing = productId
      ? current.find((product) => product.id === productId)
      : undefined;

    const units = loadUnits();
    const selectedUnit =
      units.find((unit) => unit.id === values.unitId) ??
      units.find((unit) => unit.abbreviation === values.unit);
    const unitAbbreviation = selectedUnit?.abbreviation ?? values.unit;
    const unitId = selectedUnit?.id ?? (values.unitId || null);

    let nextStock = existing ? existing.stock : Math.max(0, round3(Number(values.stock) || 0));
    let movement: ProductStockMovementInput | null = null;

    if (existing && values.stockMovement && Number.isFinite(values.stockMovement.quantity)) {
      const rawQuantity = values.stockMovement.quantity;
      const quantity =
        values.stockMovement.type === "restock"
          ? Math.abs(rawQuantity)
          : rawQuantity;
      if (Math.abs(quantity) >= 0.0005) {
        nextStock = Math.max(0, round3(existing.stock + quantity));
        movement = {
          type: values.stockMovement.type,
          quantity,
          notes: values.stockMovement.notes?.trim() || undefined,
        };
      }
    }

    const product: InventoryProduct = {
      id: existing?.id ?? createInventoryProductId(),
      name: values.name.trim(),
      sku:
        values.sku.trim() ||
        existing?.sku ||
        generateSku(
          loadCategories().find((category) => category.id === values.categoryId)?.name ??
            values.categoryId,
        ),
      barcode: values.barcode.trim() || existing?.barcode || "",
      categoryId: values.categoryId,
      unit: unitAbbreviation,
      unitId,
      price: Math.max(0, Math.round(values.price)),
      costPrice: Math.max(0, Math.round(values.costPrice)),
      stock: nextStock,
      minStock: Math.max(0, Math.round(values.minStock)),
      isActive: values.isActive,
      emoji: values.emoji || existing?.emoji || "📦",
      tint: existing?.tint ?? "from-slate-100 to-slate-50 dark:from-slate-500/15 dark:to-slate-500/5",
      sold30d: existing?.sold30d ?? 0,
      supplierId: values.supplierId ?? null,
      supplierName: values.supplierName ?? null,
      // Foto dikelola lewat endpoint foto; simpan produk tidak boleh menimpa URL foto terbaru.
      imageUrl: existing?.imageUrl,
      modifierGroupIds: values.modifierGroupIds ?? existing?.modifierGroupIds,
    };

    const nextProducts = existing
      ? current.map((item) => (item.id === product.id ? product : item))
      : [product, ...current];
    saveInventoryProducts(nextProducts);

    enqueueSyncItem("product_upsert", {
      isNew: !existing,
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        barcode: product.barcode,
        unitId: product.unitId ?? null,
        unit: product.unit,
        categoryId: product.categoryId,
        supplierId: product.supplierId ?? null,
        supplierName: product.supplierName ?? null,
        price: product.price,
        costPrice: product.costPrice,
        stock: product.stock,
        minStock: product.minStock,
        isActive: product.isActive,
        imageUrl: product.imageUrl,
        ...(values.modifierGroupIds ? { modifierGroupIds: values.modifierGroupIds } : {}),
      },
    });

    if (movement) {
      enqueueSyncItem("stock_movement", {
        id: createMovementId(),
        productId: product.id,
        productName: product.name,
        type: movement.type,
        quantity: movement.quantity,
        notes: movement.notes ?? null,
        occurredAt: new Date().toISOString(),
      });
    }

    triggerSync();
    return product;
  };

  const updateProductPhoto = (productId: string, imageUrl: string | undefined) => {
    const current = loadInventoryProducts();
    const next = current.map((product) =>
      product.id === productId ? { ...product, imageUrl } : product,
    );
    saveInventoryProducts(next);
  };

  const deleteProduct = (productId: string) => {
    const current = loadInventoryProducts();
    const existing = current.find((product) => product.id === productId);
    const backendId = resolveBackendProductId(productId);

    saveInventoryProducts(current.filter((product) => product.id !== productId));
    enqueueSyncItem("product_delete", {
      id: productId,
      backendId,
      name: existing?.name ?? "",
    });
    triggerSync();
  };

  return { products, saveProduct, deleteProduct, updateProductPhoto };
}

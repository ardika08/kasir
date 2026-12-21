import { categories, mockProducts, type Product } from "./mock";
import { suppliers } from "./suppliers";

export type InventoryProduct = Product & {
  costPrice: number;
  minStock: number;
  isActive: boolean;
  unitId?: string | null;
  supplierId?: string | null;
  supplierName: string | null;
  sold30d: number;
  imageUrl?: string;
};

const overrides: Record<string, Partial<InventoryProduct>> = {
  "prd-004": {
    minStock: 15,
    supplierName: "CV Sumber Pangan",
    sold30d: 74,
  },
  "prd-005": {
    minStock: 12,
    supplierName: "CV Sumber Pangan",
    sold30d: 96,
  },
  "prd-007": {
    minStock: 30,
    supplierName: "PT Camilan Nusantara",
    sold30d: 87,
  },
  "prd-008": {
    minStock: 20,
    supplierName: "PT Camilan Nusantara",
    sold30d: 63,
  },
  "prd-009": {
    minStock: 10,
    isActive: false,
    supplierName: null,
    sold30d: 0,
  },
  "prd-011": {
    minStock: 12,
    supplierName: "CV Sumber Pangan",
    sold30d: 51,
  },
  "prd-012": {
    minStock: 10,
    supplierName: "CV Sumber Pangan",
    sold30d: 29,
  },
};

const supplierIdByName = new Map(suppliers.map((supplier) => [supplier.name, supplier.id]));

export const inventoryProducts: InventoryProduct[] = mockProducts.map((product) => {
  const merged = {
    ...product,
    costPrice: Math.round(product.price * 0.68),
    minStock: 10,
    isActive: true,
    supplierName: "CV Sumber Pangan" as string | null,
    sold30d: Math.max(4, Math.round(product.stock * 1.4)),
    ...overrides[product.id],
  };

  return {
    ...merged,
    supplierId: merged.supplierName ? supplierIdByName.get(merged.supplierName) ?? null : null,
  };
});

export function getCategoryName(categoryId: string): string {
  return categories.find((category) => category.id === categoryId)?.name ?? "Lainnya";
}

/** Ambang per produk; data lama tanpa minStock mengikuti default inventori (10). */
export function productStockStatus(product: Pick<Product, "stock" | "minStock">): "out" | "low" | "safe" {
  if (product.stock <= 0) return "out";
  if (product.stock <= (product.minStock ?? 10)) return "low";
  return "safe";
}

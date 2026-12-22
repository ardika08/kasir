import { useEffect, useState } from "react";
import { sortCategories, type CategoryOption } from "../data/categories";
import { resolveBackendCategoryId } from "../lib/catalog";
import {
  createCategoryId,
  loadCategories,
  saveCategories,
  subscribeCategories,
} from "../lib/category-storage";
import { loadInventoryProducts, saveInventoryProducts } from "../lib/inventory-storage";
import { enqueueSyncItem } from "../lib/sync-queue";
import { triggerSync } from "../lib/sync-engine";

function enqueueCategoryUpsert(category: CategoryOption, backendId: string | null): void {
  enqueueSyncItem("category_upsert", {
    category: {
      id: category.id,
      backendId,
      name: category.name,
      sortOrder: category.sortOrder,
    },
  });
}

/**
 * Kategori toko, offline-first seperti satuan/supplier: perubahan langsung
 * tersimpan di perangkat, masuk antrean sinkron, dan dikirim saat online.
 */
export function useCategories() {
  const [categories, setCategories] = useState<CategoryOption[]>(() => loadCategories());

  useEffect(
    () =>
      subscribeCategories(() => {
        setCategories((current) => {
          const next = loadCategories();
          return JSON.stringify(next) === JSON.stringify(current) ? current : next;
        });
      }),
    [],
  );

  const saveCategory = (name: string, categoryId?: string): CategoryOption => {
    const current = loadCategories();
    const existing = categoryId ? current.find((item) => item.id === categoryId) : undefined;
    const maxOrder = current.reduce((max, item) => Math.max(max, item.sortOrder), 0);

    const category: CategoryOption = {
      id: existing?.id ?? createCategoryId(),
      name: name.trim(),
      sortOrder: existing?.sortOrder ?? maxOrder + 1,
    };

    saveCategories(
      existing
        ? current.map((item) => (item.id === category.id ? category : item))
        : [...current, category],
    );
    enqueueCategoryUpsert(category, existing ? resolveBackendCategoryId(existing.id) : null);
    triggerSync();
    return category;
  };

  /** Naik/turun satu langkah; urutan dirapikan jadi 1..n dan yang berubah dikirim. */
  const moveCategory = (categoryId: string, direction: "up" | "down") => {
    const ordered = sortCategories(loadCategories());
    const index = ordered.findIndex((item) => item.id === categoryId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index === -1 || target < 0 || target >= ordered.length) return;

    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    const changed: CategoryOption[] = [];
    const next = ordered.map((item, position) => {
      if (item.sortOrder === position + 1) return item;
      const updated = { ...item, sortOrder: position + 1 };
      changed.push(updated);
      return updated;
    });

    saveCategories(next);
    for (const item of changed) {
      enqueueCategoryUpsert(item, resolveBackendCategoryId(item.id));
    }
    triggerSync();
  };

  /** Hapus kategori; produknya menjadi tanpa kategori (server melakukan hal yang sama). */
  const deleteCategory = (categoryId: string) => {
    const current = loadCategories();
    const existing = current.find((item) => item.id === categoryId);
    const backendId = resolveBackendCategoryId(categoryId);

    saveCategories(current.filter((item) => item.id !== categoryId));
    const products = loadInventoryProducts();
    if (products.some((product) => product.categoryId === categoryId)) {
      saveInventoryProducts(
        products.map((product) =>
          product.categoryId === categoryId ? { ...product, categoryId: "" } : product,
        ),
      );
    }

    enqueueSyncItem("category_delete", {
      id: categoryId,
      backendId,
      name: existing?.name ?? "",
    });
    triggerSync();
  };

  return { categories, saveCategory, moveCategory, deleteCategory };
}

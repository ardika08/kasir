import { useEffect, useState } from "react";
import { sortModifierGroups, type ModifierGroup } from "../data/modifiers";
import { updateModifierOptionAvailability } from "../lib/api";
import { loadInventoryProducts, saveInventoryProducts } from "../lib/inventory-storage";
import {
  loadModifierGroups,
  patchModifierOption,
  saveModifierGroups,
  subscribeModifierGroups,
} from "../lib/modifier-storage";
import { enqueueSyncItem } from "../lib/sync-queue";
import { triggerSync } from "../lib/sync-engine";

/**
 * Upsert grup penuh dari pengelola grup. `availabilityChanged` = id opsi yang status
 * habis/tersedianya memang diubah pengguna; opsi lama lainnya dikirim TANPA
 * `isAvailable` agar server mempertahankan status terkini (mis. ditandai habis kasir lain).
 */
function enqueueGroupUpsert(
  group: ModifierGroup,
  productIds: string[] | undefined,
  availabilityChanged: ReadonlySet<string>,
): void {
  enqueueSyncItem("modifier_group_upsert", {
    group: {
      id: group.id,
      name: group.name,
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      sortOrder: group.sortOrder,
      options: group.options.map((option) => ({
        id: option.id,
        name: option.name,
        price: option.price,
        ...(availabilityChanged.has(option.id) ? { isAvailable: option.isAvailable } : {}),
        sortOrder: option.sortOrder,
      })),
      ...(productIds ? { productIds } : {}),
    },
  });
}

/**
 * Upsert khusus urutan (naik/turun): hanya id, nama (wajib di sync push), dan
 * sort_order. Tanpa `options`/`product_ids`/min/max → server tidak mengubahnya,
 * jadi data opsi basi di perangkat ini tidak menimpa perubahan perangkat lain.
 */
function enqueueGroupOrder(group: ModifierGroup): void {
  enqueueSyncItem("modifier_group_upsert", {
    orderOnly: true,
    group: { id: group.id, name: group.name, sortOrder: group.sortOrder },
  });
}

/** Id produk lokal yang memakai grup ini (sumber: `product.modifierGroupIds`). */
export function productIdsForGroup(groupId: string): string[] {
  return loadInventoryProducts()
    .filter((product) => product.modifierGroupIds?.includes(groupId))
    .map((product) => product.id);
}

/**
 * Grup pilihan (topping) toko, offline-first seperti kategori: perubahan langsung
 * tersimpan di perangkat, masuk antrean sinkron, dan dikirim saat online.
 * Tanda habis/tersedia memakai REST dan hanya bisa saat online.
 */
export function useModifierGroups() {
  const [groups, setGroups] = useState<ModifierGroup[]>(() => loadModifierGroups());

  useEffect(
    () =>
      subscribeModifierGroups(() => {
        setGroups((current) => {
          const next = loadModifierGroups();
          return JSON.stringify(next) === JSON.stringify(current) ? current : next;
        });
      }),
    [],
  );

  /**
   * Simpan grup (baru/ubah) beserta daftar produk yang memakainya. Produk yang
   * ditambahkan menaruh grup ini paling akhir; yang dilepas kehilangan grup ini.
   */
  const saveGroup = (
    input: Omit<ModifierGroup, "sortOrder"> & { sortOrder?: number },
    productIds: string[],
    /** Id opsi yang status habis/tersedianya diubah pengguna (termasuk opsi baru). */
    availabilityChanged: Iterable<string> = [],
  ) => {
    const current = loadModifierGroups();
    const existing = current.find((group) => group.id === input.id);
    const maxOrder = current.reduce((max, group) => Math.max(max, group.sortOrder), 0);
    const group: ModifierGroup = {
      id: input.id,
      name: input.name.trim(),
      minSelect: input.minSelect,
      maxSelect: input.maxSelect,
      sortOrder: input.sortOrder ?? existing?.sortOrder ?? maxOrder + 1,
      options: input.options.map((option, index) => ({
        ...option,
        name: option.name.trim(),
        sortOrder: index + 1,
      })),
    };

    saveModifierGroups(
      existing ? current.map((item) => (item.id === group.id ? group : item)) : [...current, group],
    );

    const wanted = new Set(productIds);
    const products = loadInventoryProducts();
    let productsChanged = false;
    const nextProducts = products.map((product) => {
      const ids = product.modifierGroupIds ?? [];
      const has = ids.includes(group.id);
      if (wanted.has(product.id) && !has) {
        productsChanged = true;
        return { ...product, modifierGroupIds: [...ids, group.id] };
      }
      if (!wanted.has(product.id) && has) {
        productsChanged = true;
        return { ...product, modifierGroupIds: ids.filter((id) => id !== group.id) };
      }
      return product;
    });
    if (productsChanged) saveInventoryProducts(nextProducts);

    enqueueGroupUpsert(group, [...wanted], new Set(availabilityChanged));
    triggerSync();
    return group;
  };

  /** Naik/turun satu langkah; urutan dirapikan jadi 1..n dan yang berubah dikirim. */
  const moveGroup = (groupId: string, direction: "up" | "down") => {
    const ordered = sortModifierGroups(loadModifierGroups());
    const index = ordered.findIndex((group) => group.id === groupId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index === -1 || target < 0 || target >= ordered.length) return;

    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    const changed: ModifierGroup[] = [];
    const next = ordered.map((group, position) => {
      if (group.sortOrder === position + 1) return group;
      const updated = { ...group, sortOrder: position + 1 };
      changed.push(updated);
      return updated;
    });

    saveModifierGroups(next);
    // Upsert khusus urutan: opsi & keanggotaan produk tidak ikut dikirim.
    for (const group of changed) enqueueGroupOrder(group);
    triggerSync();
  };

  /** Hapus grup; produk yang memakainya dilepas (server melakukan hal yang sama). */
  const deleteGroup = (groupId: string) => {
    const current = loadModifierGroups();
    const existing = current.find((group) => group.id === groupId);
    saveModifierGroups(current.filter((group) => group.id !== groupId));

    const products = loadInventoryProducts();
    if (products.some((product) => product.modifierGroupIds?.includes(groupId))) {
      saveInventoryProducts(
        products.map((product) =>
          product.modifierGroupIds?.includes(groupId)
            ? { ...product, modifierGroupIds: product.modifierGroupIds.filter((id) => id !== groupId) }
            : product,
        ),
      );
    }

    enqueueSyncItem("modifier_group_delete", { id: groupId, name: existing?.name ?? "" });
    triggerSync();
  };

  /** Tandai opsi habis/tersedia lewat server (online saja), lalu simpan di perangkat. */
  const setOptionAvailability = async (optionId: string, isAvailable: boolean) => {
    const response = await updateModifierOptionAvailability(optionId, isAvailable);
    patchModifierOption(optionId, { isAvailable: response.data.is_available !== false });
  };

  return { groups, saveGroup, moveGroup, deleteGroup, setOptionAvailability };
}

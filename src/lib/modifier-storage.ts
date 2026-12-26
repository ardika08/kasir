import {
  sampleModifierGroups,
  sortModifierGroups,
  sortModifierOptions,
  type ModifierGroup,
  type ModifierOption,
} from "../data/modifiers";
import type { ApiModifierGroup } from "./api";
import { readStorage, resolveStorageKey, usesSampleCatalogFallback, writeStorage } from "./storage";
import { stableUuidFromString } from "./uuid";

/**
 * Grup pilihan disimpan per toko (namespace storage) agar panel Pilih Topping
 * bekerja penuh tanpa internet. Hubungan produk ↔ grup disimpan di produk
 * (`modifierGroupIds`), bukan di grup, supaya hanya ada satu sumber.
 */
export const MODIFIER_GROUPS_STORAGE_KEY = "kasirpro:modifier-groups:v1";
export const MODIFIER_GROUPS_CHANGED_EVENT = "kasirpro:modifier-groups-changed";

type StoredModifierGroups = {
  version: 1;
  groups: ModifierGroup[];
};

export function createModifierId(kind: "group" | "option"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return stableUuidFromString(`modifier-${kind}:${Date.now()}-${Math.random()}`);
}

function sanitizeOption(raw: unknown, position: number): ModifierOption | null {
  if (!raw || typeof raw !== "object") return null;
  const option = raw as Partial<ModifierOption>;
  if (typeof option.id !== "string" || typeof option.name !== "string") return null;
  const price = Number(option.price);
  const sortOrder = Number(option.sortOrder);
  return {
    id: option.id,
    name: option.name,
    price: Number.isFinite(price) && price > 0 ? Math.round(price) : 0,
    isAvailable: option.isAvailable !== false,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : position + 1,
  };
}

function sanitizeGroup(raw: unknown): ModifierGroup | null {
  if (!raw || typeof raw !== "object") return null;
  const group = raw as Partial<ModifierGroup>;
  if (typeof group.id !== "string" || typeof group.name !== "string") return null;
  const maxSelect = Math.max(1, Math.round(Number(group.maxSelect) || 1));
  const minSelect = Math.min(maxSelect, Math.max(0, Math.round(Number(group.minSelect) || 0)));
  const sortOrder = Number(group.sortOrder);
  const options = Array.isArray(group.options)
    ? group.options
        .map((option, index) => sanitizeOption(option, index))
        .filter((option): option is ModifierOption => option !== null)
    : [];
  return {
    id: group.id,
    name: group.name,
    minSelect,
    maxSelect,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    options: sortModifierOptions(options),
  };
}

export function loadModifierGroups(): ModifierGroup[] {
  const stored = readStorage<Partial<StoredModifierGroups> | null>(MODIFIER_GROUPS_STORAGE_KEY, null);
  if (!stored || stored.version !== 1 || !Array.isArray(stored.groups)) {
    return usesSampleCatalogFallback() ? sampleModifierGroups : [];
  }
  return sortModifierGroups(
    stored.groups
      .map((group) => sanitizeGroup(group))
      .filter((group): group is ModifierGroup => group !== null),
  );
}

function notifyModifierGroupsChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(MODIFIER_GROUPS_CHANGED_EVENT));
}

export function saveModifierGroups(groups: ModifierGroup[]): void {
  const payload: StoredModifierGroups = { version: 1, groups: sortModifierGroups(groups) };
  writeStorage(MODIFIER_GROUPS_STORAGE_KEY, payload);
  notifyModifierGroupsChanged();
}

export function subscribeModifierGroups(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handleLocal = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === resolveStorageKey(MODIFIER_GROUPS_STORAGE_KEY)) listener();
  };

  window.addEventListener(MODIFIER_GROUPS_CHANGED_EVENT, handleLocal);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(MODIFIER_GROUPS_CHANGED_EVENT, handleLocal);
    window.removeEventListener("storage", handleStorage);
  };
}

/** Perbarui satu opsi (mis. setelah PATCH ketersediaan berhasil). */
export function patchModifierOption(optionId: string, patch: Partial<ModifierOption>): void {
  let changed = false;
  const next = loadModifierGroups().map((group) => {
    if (!group.options.some((option) => option.id === optionId)) return group;
    changed = true;
    return {
      ...group,
      options: group.options.map((option) => (option.id === optionId ? { ...option, ...patch } : option)),
    };
  });
  if (changed) saveModifierGroups(next);
}

export function modifierGroupFromApi(api: ApiModifierGroup): ModifierGroup {
  const maxSelect = Math.max(1, Math.round(Number(api.max_select) || 1));
  return {
    id: api.id,
    name: api.name,
    minSelect: Math.min(maxSelect, Math.max(0, Math.round(Number(api.min_select) || 0))),
    maxSelect,
    sortOrder: Number(api.sort_order) || 0,
    options: sortModifierOptions(
      (api.options ?? [])
        .filter((option) => option && typeof option.id === "string")
        .map((option, index) => ({
          id: option.id,
          name: option.name,
          price: Math.max(0, Math.round(Number(option.price) || 0)),
          isAvailable: option.is_available !== false,
          sortOrder: Number.isFinite(Number(option.sort_order)) ? Number(option.sort_order) : index + 1,
        })),
    ),
  };
}

export type PendingModifierState = {
  pendingGroupUpserts: Set<string>;
  pendingGroupDeletes: Set<string>;
};

/**
 * Gabungkan grup dari `/sync/pull`. Perubahan lokal yang masih di antrean
 * menang; grup terhapus di server (`deleted_at` / `deleted_modifier_groups`)
 * dibuang dari perangkat.
 */
export function applyPulledModifierGroups(
  apiGroups: ApiModifierGroup[],
  deletedIds: string[],
  state: PendingModifierState,
  options: { fullSnapshot?: boolean } = {},
): ModifierGroup[] {
  const existing = loadModifierGroups();
  const existingById = new Map(existing.map((group) => [group.id, group]));
  const deleted = new Set(deletedIds);
  const output = new Map<string, ModifierGroup>();
  const seen = new Set<string>();

  for (const api of apiGroups) {
    if (!api || typeof api.id !== "string") continue;
    seen.add(api.id);
    if (state.pendingGroupDeletes.has(api.id)) continue;
    if (state.pendingGroupUpserts.has(api.id)) {
      const local = existingById.get(api.id);
      if (local) output.set(local.id, local);
      continue;
    }
    if (api.deleted_at || deleted.has(api.id)) continue;
    output.set(api.id, modifierGroupFromApi(api));
  }

  for (const local of existing) {
    if (output.has(local.id)) continue;
    if (state.pendingGroupUpserts.has(local.id)) {
      output.set(local.id, local);
      continue;
    }
    if (seen.has(local.id) || deleted.has(local.id)) continue;
    if (state.pendingGroupDeletes.has(local.id)) continue;
    if (options.fullSnapshot) continue;
    output.set(local.id, local);
  }

  const next = sortModifierGroups([...output.values()]);
  if (JSON.stringify(next) !== JSON.stringify(existing)) saveModifierGroups(next);
  return next;
}

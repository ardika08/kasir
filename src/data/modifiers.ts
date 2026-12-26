/**
 * Grup pilihan produk (topping/varian) milik toko. Id grup & opsi sama dengan
 * id di server (UUID; grup buatan perangkat juga memakai UUID), jadi tidak
 * perlu peta id seperti produk lama.
 */
export type ModifierOption = {
  id: string;
  name: string;
  price: number;
  isAvailable: boolean;
  sortOrder: number;
};

export type ModifierGroup = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  options: ModifierOption[];
};

/**
 * Snapshot pilihan di baris keranjang/open bill/transaksi. Nama & harga ikut
 * disimpan supaya struk tetap benar walau opsi diubah/dihapus kemudian.
 */
export type SelectedModifier = {
  groupId: string;
  groupName: string;
  optionId: string;
  optionName: string;
  price: number;
};

/** Batas sama dengan server (`ModifierGroup::MAX_*`). */
export const MODIFIER_NAME_MAX = 80;
export const MAX_GROUPS_PER_PRODUCT = 20;
export const MAX_OPTIONS_PER_GROUP = 30;
export const MAX_SELECT_LIMIT = 30;
export const MODIFIER_PRICE_MAX = 100_000_000;

const groupId = (seq: number) => `d0000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
const optionId = (seq: number) => `e0000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;

/** Grup contoh, identik dengan seeder backend (id tetap). */
export const SAMPLE_GROUP_IDS = {
  levelGula: groupId(1),
  extra: groupId(2),
  levelPedas: groupId(3),
} as const;

export const sampleModifierGroups: ModifierGroup[] = [
  {
    id: SAMPLE_GROUP_IDS.levelGula,
    name: "Level Gula",
    minSelect: 1,
    maxSelect: 1,
    sortOrder: 1,
    options: [
      { id: optionId(1), name: "Normal", price: 0, isAvailable: true, sortOrder: 1 },
      { id: optionId(2), name: "Less Sugar", price: 0, isAvailable: true, sortOrder: 2 },
    ],
  },
  {
    id: SAMPLE_GROUP_IDS.extra,
    name: "Extra",
    minSelect: 0,
    maxSelect: 2,
    sortOrder: 2,
    options: [
      { id: optionId(3), name: "Extra Shot", price: 5000, isAvailable: true, sortOrder: 1 },
      { id: optionId(4), name: "Boba", price: 4000, isAvailable: true, sortOrder: 2 },
    ],
  },
  {
    id: SAMPLE_GROUP_IDS.levelPedas,
    name: "Level Pedas",
    minSelect: 1,
    maxSelect: 1,
    sortOrder: 3,
    options: [
      { id: optionId(5), name: "Level 1", price: 0, isAvailable: true, sortOrder: 1 },
      { id: optionId(6), name: "Level 2", price: 0, isAvailable: true, sortOrder: 2 },
      { id: optionId(7), name: "Level 3", price: 0, isAvailable: true, sortOrder: 3 },
    ],
  },
];

export function sortModifierGroups(groups: ModifierGroup[]): ModifierGroup[] {
  return [...groups].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "id"),
  );
}

export function sortModifierOptions(options: ModifierOption[]): ModifierOption[] {
  return [...options].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function normalizeModifierName(name: string): string {
  return name.trim().toLowerCase();
}

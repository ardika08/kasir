export type CategoryOption = {
  id: string;
  name: string;
  sortOrder: number;
};

/** Batas nama kategori, sama dengan server. */
export const CATEGORY_NAME_MAX = 40;

/** Nilai categoryId untuk produk tanpa kategori. */
export const NO_CATEGORY = "";

/**
 * Id kategori contoh dari versi lama (sebelum kategori disimpan di server).
 * Dipakai untuk memindahkan produk lama ke kategori toko dengan nama yang sama
 * dan sebagai kategori contoh toko contoh sebelum data server tertarik.
 */
export const LEGACY_CATEGORY_NAMES: Record<string, string> = {
  minuman: "Minuman",
  makanan: "Makanan",
  snack: "Snack",
  sembako: "Sembako",
};

/** Kategori contoh untuk toko contoh (fallback sebelum tarik data pertama). */
export const sampleCategories: CategoryOption[] = Object.entries(LEGACY_CATEGORY_NAMES).map(
  ([id, name], index) => ({ id, name, sortOrder: index + 1 }),
);

export function sortCategories(categories: CategoryOption[]): CategoryOption[] {
  return [...categories].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "id"),
  );
}

export function normalizeCategoryName(name: string): string {
  return name.trim().toLowerCase();
}

/** Nama kategori untuk ditampilkan; produk tanpa kategori/kategori tak dikenal tampil "Tanpa kategori". */
export function categoryNameFor(
  categoryId: string | null | undefined,
  categories: CategoryOption[],
): string {
  if (!categoryId) return "Tanpa kategori";
  return categories.find((category) => category.id === categoryId)?.name ?? "Tanpa kategori";
}

import type { Product } from "../data/mock";

export function normalizeKeyword(value: string): string {
  return value.trim().toLowerCase();
}

export function matchesKeyword(product: Product, keyword: string): boolean {
  if (!keyword) return true;

  return (
    product.name.toLowerCase().includes(keyword) ||
    product.sku.toLowerCase().includes(keyword) ||
    product.barcode.includes(keyword)
  );
}

/**
 * Urutan baku produk di kasir: nama A–Z (angka alami, abaikan huruf besar/kecil),
 * id sebagai pemutus seri. Produk belum punya kolom urutan, jadi urutan ini
 * deterministik dan tidak berubah karena stok atau sinkronisasi.
 */
export function compareProductsByName(
  a: Pick<Product, "id" | "name">,
  b: Pick<Product, "id" | "name">,
): number {
  const byName = a.name.localeCompare(b.name, "id", { numeric: true, sensitivity: "base" });
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function rankProduct(product: Product, keyword: string): number {
  const name = product.name.toLowerCase();

  if (name === keyword) return 0;
  if (name.startsWith(keyword)) return 1;
  if (name.includes(keyword)) return 2;
  if (product.sku.toLowerCase().startsWith(keyword)) return 3;
  if (product.barcode.startsWith(keyword)) return 4;
  return 5;
}

export function searchProducts(
  products: Product[],
  keyword: string,
  limit?: number,
): Product[] {
  const normalized = normalizeKeyword(keyword);

  const results = products
    .filter((product) => matchesKeyword(product, normalized))
    .sort((a, b) => {
      const byRank = rankProduct(a, normalized) - rankProduct(b, normalized);
      if (byRank !== 0) return byRank;
      return compareProductsByName(a, b);
    });

  return typeof limit === "number" ? results.slice(0, limit) : results;
}

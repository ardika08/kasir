import { formatRupiah } from "../lib/format";
import { SAMPLE_GROUP_IDS } from "./modifiers";

export type Product = {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  price: number;
  stock: number;
  minStock?: number;
  unit: string;
  categoryId: string;
  emoji: string;
  tint: string;
  /** Grup pilihan (topping) yang tertempel, urut sesuai urutan di produk. */
  modifierGroupIds?: string[];
};

export type StorePlan = "free" | "premium";

export type StoreProfile = {
  name: string;
  address: string;
  phone: string;
  initials: string;
  plan: StorePlan;
  receiptWidth: "58mm" | "80mm";
};

export const storeProfile: StoreProfile = {
  name: "Warung Sinar Jaya",
  address: "Jl. Merdeka No. 21, Bandung",
  phone: "0812-3456-7890",
  initials: "WS",
  plan: "free",
  receiptWidth: "80mm",
};

// Kategori kini milik toko (src/data/categories.ts). categoryId produk contoh di bawah
// ("minuman", dst.) adalah id lama yang dipetakan lewat LEGACY_CATEGORY_NAMES.
export const mockProducts: Product[] = [
  {
    id: "prd-001",
    name: "Kopi Susu Gula Aren",
    sku: "KOP-001",
    barcode: "8991002100011",
    price: 18000,
    stock: 42,
    unit: "pcs",
    categoryId: "minuman",
    emoji: "🥤",
    tint: "from-amber-100 to-orange-50 dark:from-amber-500/15 dark:to-orange-500/5",
    modifierGroupIds: [SAMPLE_GROUP_IDS.levelGula, SAMPLE_GROUP_IDS.extra],
  },
  {
    id: "prd-002",
    name: "Es Teh Manis",
    sku: "MIN-002",
    barcode: "8991002100028",
    price: 8000,
    stock: 64,
    unit: "pcs",
    categoryId: "minuman",
    emoji: "🧋",
    tint: "from-sky-100 to-blue-50 dark:from-sky-500/15 dark:to-blue-500/5",
  },
  {
    id: "prd-003",
    name: "Nasi Goreng Spesial",
    sku: "MKN-003",
    barcode: "8991002100035",
    price: 25000,
    stock: 18,
    unit: "porsi",
    categoryId: "makanan",
    emoji: "🍛",
    tint: "from-orange-100 to-amber-50 dark:from-orange-500/15 dark:to-amber-500/5",
  },
  {
    id: "prd-004",
    name: "Ayam Geprek Sambal Ijo",
    sku: "MKN-004",
    barcode: "8991002100042",
    price: 22000,
    stock: 12,
    unit: "porsi",
    categoryId: "makanan",
    emoji: "🍗",
    tint: "from-red-100 to-rose-50 dark:from-red-500/15 dark:to-rose-500/5",
    modifierGroupIds: [SAMPLE_GROUP_IDS.levelPedas],
  },
  {
    id: "prd-005",
    name: "Roti Bakar Cokelat",
    sku: "MKN-005",
    barcode: "8991002100059",
    price: 15000,
    stock: 9,
    unit: "porsi",
    categoryId: "makanan",
    emoji: "🍞",
    tint: "from-yellow-100 to-amber-50 dark:from-yellow-500/15 dark:to-amber-500/5",
  },
  {
    id: "prd-006",
    name: "Air Mineral 600ml",
    sku: "MIN-006",
    barcode: "8991002100066",
    price: 5000,
    stock: 120,
    unit: "botol",
    categoryId: "minuman",
    emoji: "💧",
    tint: "from-cyan-100 to-sky-50 dark:from-cyan-500/15 dark:to-sky-500/5",
  },
  {
    id: "prd-007",
    name: "Keripik Singkong Pedas",
    sku: "SNK-007",
    barcode: "8991002100073",
    price: 12000,
    stock: 27,
    unit: "bungkus",
    categoryId: "snack",
    emoji: "🥟",
    tint: "from-rose-100 to-pink-50 dark:from-rose-500/15 dark:to-pink-500/5",
  },
  {
    id: "prd-008",
    name: "Donat Gula Halus",
    sku: "SNK-008",
    barcode: "8991002100080",
    price: 10000,
    stock: 15,
    unit: "pcs",
    categoryId: "snack",
    emoji: "🍩",
    tint: "from-fuchsia-100 to-purple-50 dark:from-fuchsia-500/15 dark:to-purple-500/5",
  },
  {
    id: "prd-009",
    name: "Mie Instan Goreng",
    sku: "MKN-009",
    barcode: "8991002100097",
    price: 12000,
    stock: 0,
    unit: "porsi",
    categoryId: "makanan",
    emoji: "🍜",
    tint: "from-stone-100 to-neutral-50 dark:from-stone-500/15 dark:to-neutral-500/5",
  },
  {
    id: "prd-010",
    name: "Susu UHT 250ml",
    sku: "MIN-010",
    barcode: "8991002100103",
    price: 7000,
    stock: 36,
    unit: "kotak",
    categoryId: "minuman",
    emoji: "🥛",
    tint: "from-blue-100 to-indigo-50 dark:from-blue-500/15 dark:to-indigo-500/5",
  },
  {
    id: "prd-011",
    name: "Telur Ayam",
    sku: "SMB-011",
    barcode: "8991002100110",
    price: 32000,
    stock: 24,
    unit: "kg",
    categoryId: "sembako",
    emoji: "🥚",
    tint: "from-amber-100 to-yellow-50 dark:from-amber-500/15 dark:to-yellow-500/5",
  },
  {
    id: "prd-012",
    name: "Beras Premium 5kg",
    sku: "SMB-012",
    barcode: "8991002100127",
    price: 78000,
    stock: 8,
    unit: "karung",
    categoryId: "sembako",
    emoji: "🍚",
    tint: "from-lime-100 to-green-50 dark:from-lime-500/15 dark:to-green-500/5",
  },
];

export const todayLabel = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(new Date());

export const todayTotals = {
  transactions: 18,
  revenue: formatRupiah(642000),
  cashIn: formatRupiah(598000),
};

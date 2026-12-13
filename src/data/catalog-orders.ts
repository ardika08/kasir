export type CatalogOrderStatus = "new" | "completed" | "cancelled";

export type CatalogOrderItem = {
  productId: string;
  name: string;
  emoji: string;
  unit: string;
  unitPrice: number;
  qty: number;
  subtotal: number;
};

export type CatalogOrder = {
  id: string;
  buyerName: string;
  buyerPhone: string;
  items: CatalogOrderItem[];
  total: number;
  notes: string | null;
  createdAt: string;
  status: CatalogOrderStatus;
  source: "catalog" | "whatsapp";
};

export const mockCatalogOrders: CatalogOrder[] = [
  {
    id: "ord-sample-001",
    buyerName: "Bu Sari",
    buyerPhone: "0812-3456-7890",
    items: [
      {
        productId: "prd-001",
        name: "Kopi Susu Gula Aren",
        emoji: "🥤",
        unit: "pcs",
        unitPrice: 18_000,
        qty: 2,
        subtotal: 36_000,
      },
      {
        productId: "prd-005",
        name: "Roti Bakar Cokelat",
        emoji: "🍞",
        unit: "porsi",
        unitPrice: 15_000,
        qty: 1,
        subtotal: 15_000,
      },
    ],
    total: 51_000,
    notes: "Ambil sore",
    createdAt: "2026-10-19T09:15:00+07:00",
    status: "new",
    source: "catalog",
  },
  {
    id: "ord-sample-002",
    buyerName: "Pak Budi",
    buyerPhone: "0813-3333-4444",
    items: [
      {
        productId: "prd-003",
        name: "Nasi Goreng Spesial",
        emoji: "🍛",
        unit: "porsi",
        unitPrice: 25_000,
        qty: 1,
        subtotal: 25_000,
      },
      {
        productId: "prd-002",
        name: "Es Teh Manis",
        emoji: "🧋",
        unit: "pcs",
        unitPrice: 8_000,
        qty: 2,
        subtotal: 16_000,
      },
    ],
    total: 41_000,
    notes: null,
    createdAt: "2026-10-19T08:40:00+07:00",
    status: "new",
    source: "whatsapp",
  },
  {
    id: "ord-sample-003",
    buyerName: "Bu Rina",
    buyerPhone: "0821-5555-6666",
    items: [
      {
        productId: "prd-012",
        name: "Beras Premium 5kg",
        emoji: "🍚",
        unit: "karung",
        unitPrice: 78_000,
        qty: 1,
        subtotal: 78_000,
      },
      {
        productId: "prd-011",
        name: "Telur Ayam",
        emoji: "🥚",
        unit: "kg",
        unitPrice: 32_000,
        qty: 1,
        subtotal: 32_000,
      },
    ],
    total: 110_000,
    notes: "Antar ke rumah",
    createdAt: "2026-10-18T16:20:00+07:00",
    status: "completed",
    source: "catalog",
  },
];

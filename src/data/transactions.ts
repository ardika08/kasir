export type TransactionStatus = "completed" | "open" | "voided";

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";

export type MockTransactionItem = {
  name: string;
  emoji: string;
  qty: number;
  unitPrice: number;
  discount?: {
    type: "nominal" | "percent";
    value: number;
  };
  subtotal: number;
};

export type MockPayment = {
  method: PaymentMethod;
  amount: number;
  tenderedAmount?: number;
  changeAmount?: number;
};

export type MockTransaction = {
  id: string;
  number: string;
  occurredAt: string;
  customerName: string | null;
  cashierName: string;
  status: TransactionStatus;
  items: MockTransactionItem[];
  payments: MockPayment[];
  subtotal: number;
  discountTotal: number;
  total: number;
};

export const mockTransactions: MockTransaction[] = [
  {
    id: "trx-012",
    number: "TRX-20261018-012",
    occurredAt: "2026-10-18T14:32:00+07:00",
    customerName: "Bu Sari",
    cashierName: "Andi",
    status: "completed",
    items: [
      {
        name: "Kopi Susu Gula Aren",
        emoji: "🥤",
        qty: 2,
        unitPrice: 18_000,
        discount: { type: "nominal", value: 2_000 },
        subtotal: 34_000,
      },
      { name: "Roti Bakar Cokelat", emoji: "🍞", qty: 1, unitPrice: 15_000, subtotal: 15_000 },
    ],
    payments: [{ method: "cash", amount: 49_000, tenderedAmount: 50_000, changeAmount: 1_000 }],
    subtotal: 51_000,
    discountTotal: 2_000,
    total: 49_000,
  },
  {
    id: "trx-011",
    number: "TRX-20261018-011",
    occurredAt: "2026-10-18T13:05:00+07:00",
    customerName: "Pak Budi",
    cashierName: "Andi",
    status: "completed",
    items: [
      { name: "Nasi Goreng Spesial", emoji: "🍛", qty: 2, unitPrice: 25_000, subtotal: 50_000 },
      { name: "Es Teh Manis", emoji: "🧋", qty: 2, unitPrice: 8_000, subtotal: 16_000 },
    ],
    payments: [{ method: "qris", amount: 66_000 }],
    subtotal: 66_000,
    discountTotal: 0,
    total: 66_000,
  },
  {
    id: "trx-010",
    number: "TRX-20261018-010",
    occurredAt: "2026-10-18T12:40:00+07:00",
    customerName: null,
    cashierName: "Andi",
    status: "completed",
    items: [
      { name: "Es Teh Manis", emoji: "🧋", qty: 2, unitPrice: 8_000, subtotal: 16_000 },
      { name: "Donat Gula Halus", emoji: "🍩", qty: 1, unitPrice: 10_000, subtotal: 10_000 },
    ],
    payments: [{ method: "cash", amount: 26_000, tenderedAmount: 30_000, changeAmount: 4_000 }],
    subtotal: 26_000,
    discountTotal: 0,
    total: 26_000,
  },
  {
    id: "trx-009",
    number: "TRX-20261018-009",
    occurredAt: "2026-10-18T11:15:00+07:00",
    customerName: "Bu Rina",
    cashierName: "Dewi",
    status: "open",
    items: [
      { name: "Ayam Geprek Sambal Ijo", emoji: "🍗", qty: 2, unitPrice: 22_000, subtotal: 44_000 },
      { name: "Air Mineral 600ml", emoji: "💧", qty: 1, unitPrice: 5_000, subtotal: 5_000 },
    ],
    payments: [],
    subtotal: 49_000,
    discountTotal: 0,
    total: 49_000,
  },
  {
    id: "trx-008",
    number: "TRX-20261018-008",
    occurredAt: "2026-10-18T10:02:00+07:00",
    customerName: "Mas Tono",
    cashierName: "Andi",
    status: "completed",
    items: [{ name: "Mie Instan Goreng", emoji: "🍜", qty: 1, unitPrice: 12_000, subtotal: 12_000 }],
    payments: [{ method: "cash", amount: 12_000 }],
    subtotal: 12_000,
    discountTotal: 0,
    total: 12_000,
  },
  {
    id: "trx-007",
    number: "TRX-20261017-007",
    occurredAt: "2026-10-17T18:20:00+07:00",
    customerName: "Bu Sari",
    cashierName: "Andi",
    status: "completed",
    items: [
      { name: "Kopi Susu Gula Aren", emoji: "🥤", qty: 1, unitPrice: 18_000, subtotal: 18_000 },
      { name: "Nasi Goreng Spesial", emoji: "🍛", qty: 1, unitPrice: 25_000, subtotal: 25_000 },
    ],
    payments: [{ method: "qris", amount: 43_000 }],
    subtotal: 43_000,
    discountTotal: 0,
    total: 43_000,
  },
  {
    id: "trx-006",
    number: "TRX-20261017-006",
    occurredAt: "2026-10-17T16:45:00+07:00",
    customerName: null,
    cashierName: "Dewi",
    status: "completed",
    items: [
      { name: "Beras Premium 5kg", emoji: "🍚", qty: 1, unitPrice: 78_000, subtotal: 78_000 },
      { name: "Telur Ayam", emoji: "🥚", qty: 2, unitPrice: 32_000, subtotal: 64_000 },
    ],
    payments: [{ method: "card", amount: 142_000 }],
    subtotal: 142_000,
    discountTotal: 0,
    total: 142_000,
  },
  {
    id: "trx-005",
    number: "TRX-20261017-005",
    occurredAt: "2026-10-17T14:10:00+07:00",
    customerName: "Pak Andi",
    cashierName: "Andi",
    status: "completed",
    items: [
      { name: "Kopi Susu Gula Aren", emoji: "🥤", qty: 1, unitPrice: 18_000, subtotal: 18_000 },
      { name: "Donat Gula Halus", emoji: "🍩", qty: 1, unitPrice: 10_000, subtotal: 10_000 },
    ],
    payments: [{ method: "cash", amount: 28_000 }],
    subtotal: 28_000,
    discountTotal: 0,
    total: 28_000,
  },
  {
    id: "trx-004",
    number: "TRX-20261016-004",
    occurredAt: "2026-10-16T19:05:00+07:00",
    customerName: "Bu Dewi",
    cashierName: "Dewi",
    status: "open",
    items: [
      { name: "Nasi Goreng Spesial", emoji: "🍛", qty: 2, unitPrice: 25_000, subtotal: 50_000 },
      { name: "Ayam Geprek Sambal Ijo", emoji: "🍗", qty: 1, unitPrice: 22_000, subtotal: 22_000 },
      { name: "Es Teh Manis", emoji: "🧋", qty: 2, unitPrice: 8_000, subtotal: 16_000 },
    ],
    payments: [],
    subtotal: 88_000,
    discountTotal: 0,
    total: 88_000,
  },
  {
    id: "trx-003",
    number: "TRX-20261016-003",
    occurredAt: "2026-10-16T15:30:00+07:00",
    customerName: null,
    cashierName: "Andi",
    status: "voided",
    items: [{ name: "Es Teh Manis", emoji: "🧋", qty: 1, unitPrice: 8_000, subtotal: 8_000 }],
    payments: [{ method: "cash", amount: 8_000 }],
    subtotal: 8_000,
    discountTotal: 0,
    total: 8_000,
  },
  {
    id: "trx-002",
    number: "TRX-20261015-002",
    occurredAt: "2026-10-15T12:25:00+07:00",
    customerName: "Pak Budi",
    cashierName: "Dewi",
    status: "completed",
    items: [
      { name: "Keripik Singkong Pedas", emoji: "🥟", qty: 2, unitPrice: 12_000, subtotal: 24_000 },
      { name: "Air Mineral 600ml", emoji: "💧", qty: 1, unitPrice: 5_000, subtotal: 5_000 },
      { name: "Susu UHT 250ml", emoji: "🥛", qty: 1, unitPrice: 7_000, subtotal: 7_000 },
    ],
    payments: [{ method: "cash", amount: 36_000 }],
    subtotal: 36_000,
    discountTotal: 0,
    total: 36_000,
  },
  {
    id: "trx-001",
    number: "TRX-20261014-001",
    occurredAt: "2026-10-14T09:45:00+07:00",
    customerName: "Bu Rina",
    cashierName: "Andi",
    status: "completed",
    items: [
      { name: "Beras Premium 5kg", emoji: "🍚", qty: 1, unitPrice: 78_000, subtotal: 78_000 },
      { name: "Telur Ayam", emoji: "🥚", qty: 1, unitPrice: 32_000, subtotal: 32_000 },
      { name: "Kopi Susu Gula Aren", emoji: "🥤", qty: 1, unitPrice: 18_000, subtotal: 18_000 },
    ],
    payments: [{ method: "qris", amount: 128_000 }],
    subtotal: 128_000,
    discountTotal: 0,
    total: 128_000,
  },
];

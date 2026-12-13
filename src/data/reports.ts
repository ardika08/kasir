export type ReportSummary = {
  transactions: number;
  revenue: number;
  cashIn: number;
  transactionsDelta: number;
  revenueDelta: number;
  cashInDelta: number;
};

export type TrendPoint = {
  label: string;
  fullLabel: string;
  value: number;
};

export type TopProduct = {
  productId: string;
  name: string;
  emoji: string;
  unit: string;
  qty: number;
  revenue: number;
};

export const reportSummary: ReportSummary = {
  transactions: 18,
  revenue: 642000,
  cashIn: 598000,
  transactionsDelta: 12.5,
  revenueDelta: 8.4,
  cashInDelta: 6.1,
};

export const dailyTrend: TrendPoint[] = [
  { label: "Sen", fullLabel: "Senin, 12 Okt", value: 415000 },
  { label: "Sel", fullLabel: "Selasa, 13 Okt", value: 512000 },
  { label: "Rab", fullLabel: "Rabu, 14 Okt", value: 468000 },
  { label: "Kam", fullLabel: "Kamis, 15 Okt", value: 598000 },
  { label: "Jum", fullLabel: "Jumat, 16 Okt", value: 724000 },
  { label: "Sab", fullLabel: "Sabtu, 17 Okt", value: 592000 },
  { label: "Min", fullLabel: "Minggu, 18 Okt", value: 642000 },
];

export const monthlyTrend: TrendPoint[] = [
  { label: "Mei", fullLabel: "Mei 2026", value: 9840000 },
  { label: "Jun", fullLabel: "Juni 2026", value: 11250000 },
  { label: "Jul", fullLabel: "Juli 2026", value: 10480000 },
  { label: "Agu", fullLabel: "Agustus 2026", value: 12960000 },
  { label: "Sep", fullLabel: "September 2026", value: 14120000 },
  { label: "Okt", fullLabel: "Oktober 2026", value: 13740000 },
];

export const previousDailyTrend: TrendPoint[] = [
  { label: "Sen", fullLabel: "Senin, 5 Okt", value: 388000 },
  { label: "Sel", fullLabel: "Selasa, 6 Okt", value: 462000 },
  { label: "Rab", fullLabel: "Rabu, 7 Okt", value: 501000 },
  { label: "Kam", fullLabel: "Kamis, 8 Okt", value: 548000 },
  { label: "Jum", fullLabel: "Jumat, 9 Okt", value: 612000 },
  { label: "Sab", fullLabel: "Sabtu, 10 Okt", value: 554000 },
  { label: "Min", fullLabel: "Minggu, 11 Okt", value: 592000 },
];

export const previousMonthlyTrend: TrendPoint[] = [
  { label: "Mei", fullLabel: "Mei 2026", value: 9100000 },
  { label: "Jun", fullLabel: "Juni 2026", value: 10120000 },
  { label: "Jul", fullLabel: "Juli 2026", value: 9780000 },
  { label: "Agu", fullLabel: "Agustus 2026", value: 11240000 },
  { label: "Sep", fullLabel: "September 2026", value: 12080000 },
  { label: "Okt", fullLabel: "Oktober 2026", value: 12560000 },
];

export const topProducts: TopProduct[] = [
  {
    productId: "prd-001",
    name: "Kopi Susu Gula Aren",
    emoji: "🥤",
    unit: "pcs",
    qty: 34,
    revenue: 612000,
  },
  {
    productId: "prd-002",
    name: "Es Teh Manis",
    emoji: "🧋",
    unit: "pcs",
    qty: 29,
    revenue: 232000,
  },
  {
    productId: "prd-003",
    name: "Nasi Goreng Spesial",
    emoji: "🍛",
    unit: "porsi",
    qty: 21,
    revenue: 525000,
  },
  {
    productId: "prd-010",
    name: "Susu UHT 250ml",
    emoji: "🥛",
    unit: "kotak",
    qty: 18,
    revenue: 126000,
  },
  {
    productId: "prd-007",
    name: "Keripik Singkong Pedas",
    emoji: "🥟",
    unit: "bungkus",
    qty: 15,
    revenue: 180000,
  },
];

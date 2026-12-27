import { ApiError, apiRequest } from "./api";
import { calculateDiscountAmount } from "./cart";
import type { SelectedModifier } from "../data/modifiers";
import { modifiersTotal, sanitizeModifiers } from "./modifiers";
import type { InventoryProduct } from "../data/inventory";
import { loadInventoryProducts } from "./inventory-storage";
import { readStorage, writeStorage } from "./storage";
import { loadSyncQueue, type SyncQueueItem } from "./sync-queue";
import { readQueuedPayments, resolveQueuedTransactionId } from "./sync-engine";
import { storeProfile } from "../data/mock";

export type TransactionStatus = "completed" | "open" | "voided";
export type PaymentMethod = "cash" | "qris" | "transfer" | "card";
export type TransactionSyncState = "synced" | "pending" | "failed";

export type TransactionDiscount = {
  type: "nominal" | "percent";
  value: number;
};

export type TransactionPayment = {
  method: PaymentMethod;
  amount: number;
  tenderedAmount: number | null;
  changeAmount: number;
};

export type TransactionLine = {
  name: string;
  sku: string | null;
  unit: string | null;
  qty: number;
  unitPrice: number;
  grossAmount: number;
  discountType: "nominal" | "percent" | null;
  discountValue: number | null;
  discountAmount: number;
  subtotal: number;
  /** Snapshot pilihan (topping); kosong untuk item tanpa pilihan/data lama. */
  modifiers: SelectedModifier[];
};

export type TransactionQuantity = {
  unit: string | null;
  qty: number;
};

export type TransactionSummary = {
  id: string;
  number: string;
  occurredAt: string;
  customerName: string | null;
  cashierName: string | null;
  status: TransactionStatus;
  total: number;
  /** Total kuantitas lintas satuan (mis. 0,5 kg + 2 pcs = 2,5). */
  itemCount: number;
  /** Jumlah produk/baris pada transaksi. */
  productCount: number;
  /** Kuantitas dikelompokkan per satuan; satuan null berarti tanpa satuan. */
  quantities: TransactionQuantity[];
  paymentMethods: PaymentMethod[];
  syncState: TransactionSyncState;
  syncError?: string | null;
  isLocal: boolean;
};

export type TransactionDetail = TransactionSummary & {
  subtotal: number;
  itemDiscountTotal: number;
  discountTotal: number;
  orderDiscountType: "nominal" | "percent" | null;
  orderDiscountValue: number | null;
  orderDiscountAmount: number;
  paidTotal: number;
  changeTotal: number;
  items: TransactionLine[];
  payments: TransactionPayment[];
  voidedAt: string | null;
  voidedByName: string | null;
  voidReason: string | null;
};

export type ReceiptStore = {
  name: string;
  address: string | null;
  phone: string | null;
  initials: string;
  plan: "free" | "premium";
  receiptWidth: "58mm" | "80mm";
  timezone: string | null;
};

export type ReceiptWatermarkData = {
  brand: string;
};

/**
 * Watermark struk selalu memakai brand aktif. Cache lama (sebelum rebrand)
 * bisa menyimpan watermark `KasirPro` lengkap dengan `tagline`; bila ada,
 * normalisasi menjadi `{ brand: "KasirFlow" }`, bila null tetap null.
 */
function normalizeReceiptWatermark(
  watermark: ReceiptWatermarkData | null | undefined,
): ReceiptWatermarkData | null {
  return watermark ? { brand: "KasirFlow" } : null;
}

export type ReceiptData = {
  store: ReceiptStore;
  watermark: ReceiptWatermarkData | null;
  transaction: TransactionDetail;
};

export type TransactionStatusCounts = Record<"all" | TransactionStatus, number>;

export type TransactionSummaryStats = {
  total: number;
  completedCount: number;
  completedRevenue: number;
  openCount: number;
  voidedCount: number;
  voidedTotal: number;
};

export function summarizeTransactions(
  items: TransactionSummary[],
): TransactionSummaryStats {
  const stats: TransactionSummaryStats = {
    total: items.length,
    completedCount: 0,
    completedRevenue: 0,
    openCount: 0,
    voidedCount: 0,
    voidedTotal: 0,
  };

  items.forEach((transaction) => {
    if (transaction.status === "completed") {
      stats.completedCount += 1;
      stats.completedRevenue += transaction.total;
    } else if (transaction.status === "open") {
      stats.openCount += 1;
    } else if (transaction.status === "voided") {
      stats.voidedCount += 1;
      stats.voidedTotal += transaction.total;
    }
  });

  return stats;
}

export type TransactionsListMeta = {
  currentPage: number;
  perPage: number;
  total: number;
  lastPage: number;
  statusCounts: TransactionStatusCounts;
  summary: TransactionSummaryStats;
};

export type TransactionsListResult = {
  items: TransactionSummary[];
  meta: TransactionsListMeta;
};

export type ListTransactionsParams = {
  q?: string;
  status?: TransactionStatus | "all";
  from?: string;
  to?: string;
  page?: number;
  perPage?: number;
};

/* ---------- Raw backend shapes ---------- */

type ApiTransactionListItem = {
  id: string;
  transaction_number: string;
  customer_name: string | null;
  cashier_name: string | null;
  occurred_at: string | null;
  status: string;
  source?: string | null;
  total: number;
  paid_total?: number;
  change_total?: number;
  item_count: number;
  product_count?: number;
  quantities?: Array<{ unit?: string | null; qty?: number }>;
  payment_methods: string[];
  is_sample?: boolean;
};

type ApiTransactionListResponse = {
  data: ApiTransactionListItem[];
  meta: {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
    from: number | null;
    to: number | null;
    data_mode?: string;
    status_counts?: Partial<Record<"all" | TransactionStatus, number>>;
    summary?: {
      total?: number;
      completed_count?: number;
      completed_revenue?: number;
      open_count?: number;
      voided_count?: number;
      voided_total?: number;
    };
  };
};

type ApiTransactionItem = {
  id?: string;
  product_id?: string | null;
  product_name: string;
  sku: string | null;
  unit_name: string | null;
  qty: number;
  unit_price: number;
  gross_amount: number;
  discount_type: string | null;
  discount_value: number | null;
  discount_amount: number;
  subtotal: number;
  base_unit_price?: number | null;
  modifiers?: unknown;
  modifiers_total?: number;
};

type ApiPayment = {
  id?: string;
  method: string;
  amount: number;
  tendered_amount: number | null;
  change_amount: number;
  reference_number?: string | null;
  notes?: string | null;
  paid_at?: string | null;
};

type ApiTransactionDetail = {
  id: string;
  store_id?: string;
  user_id?: string | null;
  customer_name: string | null;
  cashier_name: string | null;
  transaction_number: string;
  subtotal: number;
  item_discount_total?: number;
  order_discount_amount?: number;
  order_discount_type?: string | null;
  order_discount_value?: number | null;
  discount_total: number;
  total: number;
  paid_total: number;
  change_total: number;
  status: string;
  voided_at?: string | null;
  voided_by_name?: string | null;
  void_reason?: string | null;
  source?: string | null;
  notes?: string | null;
  is_sample?: boolean;
  occurred_at: string | null;
  items: ApiTransactionItem[];
  payments: ApiPayment[];
};

type ApiReceipt = {
  store: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    logo_url?: string | null;
    initials: string;
    plan: string;
    receipt_width: string;
    timezone: string | null;
  };
  transaction: {
    id: string;
    transaction_number: string;
    occurred_at: string | null;
    status: string;
    voided_at?: string | null;
    voided_by_name?: string | null;
    void_reason?: string | null;
    customer_name: string | null;
    cashier_name: string | null;
    subtotal: number;
    item_discount_total?: number;
    order_discount_amount?: number;
    order_discount_type?: string | null;
    order_discount_value?: number | null;
    discount_total: number;
    total: number;
    paid_total: number;
    change_total: number;
  };
  items: ApiTransactionItem[];
  payments: Array<{
    method: string;
    label?: string;
    amount: number;
    tendered_amount: number | null;
    change_amount: number;
    reference_number?: string | null;
  }>;
  watermark: ReceiptWatermarkData | null;
  text?: string;
};

/* ---------- Mapping helpers ---------- */

function finiteNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function toStatus(value: unknown): TransactionStatus {
  return value === "open" || value === "voided" ? value : "completed";
}

function toPaymentMethod(value: unknown): PaymentMethod | null {
  return value === "cash" || value === "qris" || value === "transfer" || value === "card"
    ? value
    : null;
}

function toDiscountType(value: unknown): "nominal" | "percent" | null {
  return value === "nominal" || value === "percent" ? value : null;
}

function normalizeDiscount(value: unknown): TransactionDiscount | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { type?: unknown; value?: unknown };
  const type = toDiscountType(record.type);
  const amount = finiteNumber(record.value, NaN);
  if (!type || !Number.isFinite(amount) || amount <= 0) return null;
  return { type, value: amount };
}

function mapLine(item: ApiTransactionItem): TransactionLine {
  const qty = finiteNumber(item.qty);
  const unitPrice = finiteNumber(item.unit_price);
  const grossAmount = finiteNumber(item.gross_amount, Math.round(qty * unitPrice));
  return {
    name: item.product_name || "Produk",
    sku: nullableString(item.sku),
    unit: nullableString(item.unit_name),
    qty,
    unitPrice,
    grossAmount,
    discountType: toDiscountType(item.discount_type),
    discountValue:
      item.discount_value !== null && item.discount_value !== undefined
        ? finiteNumber(item.discount_value)
        : null,
    discountAmount: finiteNumber(item.discount_amount),
    subtotal: finiteNumber(item.subtotal, grossAmount),
    modifiers: sanitizeModifiers(item.modifiers),
  };
}

function mapPayment(payment: ApiPayment): TransactionPayment {
  const method = toPaymentMethod(payment.method) ?? "cash";
  return {
    method,
    amount: finiteNumber(payment.amount),
    tenderedAmount:
      payment.tendered_amount !== null && payment.tendered_amount !== undefined
        ? finiteNumber(payment.tendered_amount)
        : null,
    changeAmount: finiteNumber(payment.change_amount),
  };
}

function uniqueMethods(payments: TransactionPayment[]): PaymentMethod[] {
  const result: PaymentMethod[] = [];
  for (const payment of payments) {
    if (!result.includes(payment.method)) result.push(payment.method);
  }
  return result;
}

function normalizeQuantities(value: unknown): TransactionQuantity[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const record = entry as { unit?: unknown; qty?: unknown };
      const qty = finiteNumber(record.qty, NaN);
      if (!Number.isFinite(qty) || qty <= 0) return null;
      const unit =
        typeof record.unit === "string" && record.unit.trim() !== ""
          ? record.unit.trim()
          : null;
      return { unit, qty };
    })
    .filter((entry): entry is TransactionQuantity => entry !== null);
}

export function quantitiesFromLines(lines: TransactionLine[]): TransactionQuantity[] {
  const grouped = new Map<string, TransactionQuantity>();
  lines.forEach((line) => {
    const unit = line.unit?.trim() || null;
    const key = unit ?? "";
    const existing = grouped.get(key);
    if (existing) {
      existing.qty += line.qty;
    } else {
      grouped.set(key, { unit, qty: line.qty });
    }
  });
  return [...grouped.values()];
}

export function mapListItem(item: ApiTransactionListItem): TransactionSummary {
  const methods = Array.isArray(item.payment_methods)
    ? item.payment_methods
        .map(toPaymentMethod)
        .filter((method): method is PaymentMethod => method !== null)
    : [];

  return {
    id: String(item.id),
    number: item.transaction_number ?? "",
    occurredAt: item.occurred_at ?? "",
    customerName: nullableString(item.customer_name),
    cashierName: nullableString(item.cashier_name),
    status: toStatus(item.status),
    total: finiteNumber(item.total),
    itemCount: finiteNumber(item.item_count),
    productCount: Math.max(0, finiteNumber(item.product_count, 0)),
    quantities: normalizeQuantities(item.quantities),
    paymentMethods: methods,
    syncState: "synced",
    isLocal: false,
  };
}

export function mapTransactionDetail(api: ApiTransactionDetail): TransactionDetail {
  const items = (api.items ?? []).map(mapLine);
  const payments = (api.payments ?? []).map(mapPayment);
  const itemDiscountTotal = finiteNumber(
    api.item_discount_total,
    items.reduce((sum, item) => sum + item.discountAmount, 0),
  );
  const orderDiscountAmount = finiteNumber(
    api.order_discount_amount,
    Math.max(0, finiteNumber(api.discount_total) - itemDiscountTotal),
  );

  return {
    id: String(api.id),
    number: api.transaction_number ?? "",
    occurredAt: api.occurred_at ?? "",
    customerName: nullableString(api.customer_name),
    cashierName: nullableString(api.cashier_name),
    status: toStatus(api.status),
    total: finiteNumber(api.total),
    itemCount: items.reduce((sum, item) => sum + item.qty, 0),
    productCount: items.length,
    quantities: quantitiesFromLines(items),
    paymentMethods: uniqueMethods(payments),
    syncState: "synced",
    isLocal: false,
    subtotal: finiteNumber(api.subtotal),
    itemDiscountTotal,
    discountTotal: finiteNumber(api.discount_total),
    orderDiscountType: toDiscountType(api.order_discount_type),
    orderDiscountValue:
      api.order_discount_value !== null && api.order_discount_value !== undefined
        ? finiteNumber(api.order_discount_value)
        : null,
    orderDiscountAmount,
    paidTotal: finiteNumber(api.paid_total, finiteNumber(api.total)),
    changeTotal: finiteNumber(api.change_total),
    items,
    payments,
    voidedAt: nullableString(api.voided_at),
    voidedByName: nullableString(api.voided_by_name),
    voidReason: nullableString(api.void_reason),
  };
}

export function mapReceipt(api: ApiReceipt): ReceiptData {
  const items = (api.items ?? []).map(mapLine);
  const payments = (api.payments ?? []).map((payment) =>
    mapPayment({
      method: payment.method,
      amount: payment.amount,
      tendered_amount: payment.tendered_amount,
      change_amount: payment.change_amount,
    }),
  );
  const transaction = api.transaction;
  const itemDiscountTotal = finiteNumber(
    transaction.item_discount_total,
    items.reduce((sum, item) => sum + item.discountAmount, 0),
  );
  const orderDiscountAmount = finiteNumber(
    transaction.order_discount_amount,
    Math.max(0, finiteNumber(transaction.discount_total) - itemDiscountTotal),
  );

  const detail: TransactionDetail = {
    id: String(transaction.id),
    number: transaction.transaction_number ?? "",
    occurredAt: transaction.occurred_at ?? "",
    customerName: nullableString(transaction.customer_name),
    cashierName: nullableString(transaction.cashier_name),
    status: toStatus(transaction.status),
    total: finiteNumber(transaction.total),
    itemCount: items.reduce((sum, item) => sum + item.qty, 0),
    productCount: items.length,
    quantities: quantitiesFromLines(items),
    paymentMethods: uniqueMethods(payments),
    syncState: "synced",
    isLocal: false,
    subtotal: finiteNumber(transaction.subtotal),
    itemDiscountTotal,
    discountTotal: finiteNumber(transaction.discount_total),
    orderDiscountType: toDiscountType(transaction.order_discount_type),
    orderDiscountValue:
      transaction.order_discount_value !== null && transaction.order_discount_value !== undefined
        ? finiteNumber(transaction.order_discount_value)
        : null,
    orderDiscountAmount,
    paidTotal: finiteNumber(transaction.paid_total, finiteNumber(transaction.total)),
    changeTotal: finiteNumber(transaction.change_total),
    items,
    payments,
    voidedAt: nullableString(transaction.voided_at),
    voidedByName: nullableString(transaction.voided_by_name),
    voidReason: nullableString(transaction.void_reason),
  };

  return {
    store: {
      name: api.store.name,
      address: nullableString(api.store.address),
      phone: nullableString(api.store.phone),
      initials: api.store.initials || "?",
      plan: api.store.plan === "premium" ? "premium" : "free",
      receiptWidth: api.store.receipt_width === "58mm" ? "58mm" : "80mm",
      timezone: nullableString(api.store.timezone),
    },
    watermark: normalizeReceiptWatermark(api.watermark),
    transaction: detail,
  };
}

/* ---------- Local queue mapping ---------- */

type QueuedLine = {
  productId?: unknown;
  name?: unknown;
  qty?: unknown;
  price?: unknown;
  unitName?: unknown;
  discount?: unknown;
  modifiers?: unknown;
};

type QueuedPayload = {
  id?: unknown;
  number?: unknown;
  method?: unknown;
  total?: unknown;
  cashReceived?: unknown;
  change?: unknown;
  paidAt?: unknown;
  items?: unknown;
  orderDiscount?: unknown;
  customerName?: unknown;
  cashierName?: unknown;
};

function localProductMap(products: InventoryProduct[]): Map<string, InventoryProduct> {
  return new Map(products.map((product) => [product.id, product]));
}

export function mapQueuedTransaction(
  item: SyncQueueItem,
  products: InventoryProduct[] = loadInventoryProducts(),
  productsById: Map<string, InventoryProduct> = localProductMap(products),
): TransactionDetail {
  const payload = (item.payload ?? {}) as QueuedPayload;
  const rawLines = Array.isArray(payload.items) ? (payload.items as QueuedLine[]) : [];

  const items: TransactionLine[] = rawLines.map((line) => {
    const productId = typeof line.productId === "string" ? line.productId : "";
    const product = productsById.get(productId);
    const unitName =
      typeof line.unitName === "string" && line.unitName.trim() !== ""
        ? line.unitName.trim()
        : product?.unit ?? null;
    const qty = Math.max(0, finiteNumber(line.qty));
    // `price` di antrean = harga dasar; harga efektif = dasar + pilihan (seperti server).
    const modifiers = sanitizeModifiers(line.modifiers);
    const unitPrice =
      Math.max(0, finiteNumber(line.price, product?.price ?? 0)) + modifiersTotal(modifiers);
    const grossAmount = Math.round(qty * unitPrice);
    const discount = normalizeDiscount(line.discount);
    const discountAmount = discount
      ? calculateDiscountAmount(grossAmount, discount)
      : 0;

    const fallbackName =
      typeof line.name === "string" && line.name.trim() !== "" ? line.name.trim() : "Produk";

    return {
      name: product?.name ?? fallbackName,
      sku: product?.sku ?? null,
      unit: unitName,
      qty,
      unitPrice,
      grossAmount,
      discountType: discount?.type ?? null,
      discountValue: discount?.value ?? null,
      discountAmount,
      subtotal: Math.max(0, grossAmount - discountAmount),
      modifiers,
    };
  });

  const subtotal = items.reduce((sum, line) => sum + line.grossAmount, 0);
  const itemDiscountTotal = items.reduce((sum, line) => sum + line.discountAmount, 0);
  const orderDiscount = normalizeDiscount(payload.orderDiscount);
  const orderDiscountAmount = orderDiscount
    ? calculateDiscountAmount(Math.max(0, subtotal - itemDiscountTotal), orderDiscount)
    : 0;
  const discountTotal = itemDiscountTotal + orderDiscountAmount;
  const computedTotal = Math.max(0, subtotal - discountTotal);
  const total = Number.isFinite(Number(payload.total)) ? Number(payload.total) : computedTotal;

  const method = toPaymentMethod(payload.method) ?? "cash";
  const isCash = method === "cash";
  const cashReceived = Math.max(0, finiteNumber(payload.cashReceived, total));
  const change = Math.max(
    0,
    finiteNumber(payload.change, Math.max(0, cashReceived - total)),
  );
  const tendered = isCash ? Math.max(total, cashReceived) : null;

  const splitPayments = readQueuedPayments(payload);
  const payments: TransactionPayment[] = splitPayments
    ? splitPayments.map((part) => ({ ...part }))
    : [
        {
          method,
          amount: total,
          tenderedAmount: tendered,
          changeAmount: isCash ? change : 0,
        },
      ];
  const changeTotal = payments.reduce((sum, payment) => sum + payment.changeAmount, 0);

  const number =
    typeof payload.number === "string" && payload.number.trim() !== ""
      ? payload.number.trim()
      : "Tanpa nomor";

  return {
    id: resolveQueuedTransactionId(item),
    number,
    occurredAt:
      typeof payload.paidAt === "string" && payload.paidAt !== ""
        ? payload.paidAt
        : item.createdAt,
    customerName: nullableString(payload.customerName),
    cashierName: nullableString(payload.cashierName),
    status: "completed",
    total,
    itemCount: items.reduce((sum, line) => sum + line.qty, 0),
    productCount: items.length,
    quantities: quantitiesFromLines(items),
    paymentMethods: uniqueMethods(payments),
    syncState: item.status === "failed" ? "failed" : "pending",
    syncError: item.lastError ?? null,
    isLocal: true,
    subtotal,
    itemDiscountTotal,
    discountTotal,
    orderDiscountType: orderDiscount?.type ?? null,
    orderDiscountValue: orderDiscount?.value ?? null,
    orderDiscountAmount,
    paidTotal: total,
    changeTotal,
    items,
    payments,
    voidedAt: null,
    voidedByName: null,
    voidReason: null,
  };
}

export function toSummary(detail: TransactionDetail): TransactionSummary {
  return {
    id: detail.id,
    number: detail.number,
    occurredAt: detail.occurredAt,
    customerName: detail.customerName,
    cashierName: detail.cashierName,
    status: detail.status,
    total: detail.total,
    itemCount: detail.itemCount,
    productCount: detail.productCount,
    quantities: detail.quantities,
    paymentMethods: detail.paymentMethods,
    syncState: detail.syncState,
    syncError: detail.syncError,
    isLocal: detail.isLocal,
  };
}

export function loadLocalQueueSummaries(
  queue: SyncQueueItem[] = loadSyncQueue(),
): TransactionSummary[] {
  const products = loadInventoryProducts();
  const productsById = localProductMap(products);
  return queue
    .filter((item) => item.type === "transaction")
    .map((item) => toSummary(mapQueuedTransaction(item, products, productsById)));
}

export function findLocalQueuedDetail(
  id: string,
  queue: SyncQueueItem[] = loadSyncQueue(),
): TransactionDetail | null {
  const match = queue.find((item) => {
    if (item.type !== "transaction") return false;
    const payload = item.payload as QueuedPayload | undefined;
    return (
      resolveQueuedTransactionId(item) === id ||
      payload?.id === id ||
      item.id === id
    );
  });
  if (!match) return null;
  return mapQueuedTransaction(match);
}

export function mapLocalReceipt(detail: TransactionDetail): ReceiptData {
  const premium = storeProfile.plan === "premium";
  return {
    store: {
      name: storeProfile.name,
      address: storeProfile.address,
      phone: storeProfile.phone,
      initials: storeProfile.initials,
      plan: storeProfile.plan,
      receiptWidth: storeProfile.receiptWidth,
      timezone: null,
    },
    watermark: premium ? null : { brand: "KasirFlow" },
    transaction: detail,
  };
}

/* ---------- API calls ---------- */

export async function fetchTransactions(
  params: ListTransactionsParams = {},
): Promise<TransactionsListResult> {
  const query = new URLSearchParams({
    data_mode: "real",
    page: String(params.page ?? 1),
    per_page: String(params.perPage ?? 20),
  });

  const keyword = params.q?.trim();
  if (keyword) query.set("q", keyword);
  if (params.status && params.status !== "all") query.set("status", params.status);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);

  const response = await apiRequest<ApiTransactionListResponse>(
    `/transactions?${query.toString()}`,
  );
  const meta = response.meta;
  const items = (response.data ?? []).map(mapListItem);

  const statusCounts: TransactionStatusCounts = {
    all: Math.max(0, finiteNumber(meta?.status_counts?.all, meta?.total ?? items.length)),
    completed: Math.max(0, finiteNumber(meta?.status_counts?.completed)),
    open: Math.max(0, finiteNumber(meta?.status_counts?.open)),
    voided: Math.max(0, finiteNumber(meta?.status_counts?.voided)),
  };

  return {
    items,
    meta: {
      currentPage: finiteNumber(meta?.current_page, params.page ?? 1),
      perPage: finiteNumber(meta?.per_page, params.perPage ?? 20),
      total: finiteNumber(meta?.total, items.length),
      lastPage: Math.max(1, finiteNumber(meta?.last_page, 1)),
      statusCounts,
      summary: {
        total: finiteNumber(meta?.summary?.total, statusCounts.all),
        completedCount: finiteNumber(
          meta?.summary?.completed_count,
          statusCounts.completed,
        ),
        completedRevenue: finiteNumber(meta?.summary?.completed_revenue),
        openCount: finiteNumber(meta?.summary?.open_count, statusCounts.open),
        voidedCount: finiteNumber(meta?.summary?.voided_count, statusCounts.voided),
        voidedTotal: finiteNumber(meta?.summary?.voided_total),
      },
    },
  };
}

export async function fetchTransactionDetail(id: string): Promise<TransactionDetail> {
  const response = await apiRequest<{ data: ApiTransactionDetail }>(
    `/transactions/${encodeURIComponent(id)}`,
  );
  return mapTransactionDetail(response.data);
}

export async function fetchTransactionReceipt(id: string): Promise<ReceiptData> {
  const response = await apiRequest<{ data: ApiReceipt }>(
    `/transactions/${encodeURIComponent(id)}/receipt`,
  );
  return mapReceipt(response.data);
}

export async function voidTransaction(
  id: string,
  reason: string,
): Promise<TransactionDetail> {
  const response = await apiRequest<{ data: ApiTransactionDetail }>(
    `/transactions/${encodeURIComponent(id)}/void`,
    {
      method: "POST",
      body: {
        reason,
      },
    },
  );
  return mapTransactionDetail(response.data);
}

export function describeTransactionError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case "offline":
        return "Perangkat sedang offline.";
      case "timeout":
        return "Server tidak merespons. Coba lagi nanti.";
      case "network":
        return "Tidak dapat terhubung ke server.";
      case "server":
        return "Server sedang bermasalah.";
      case "validation":
        return error.message;
      default:
        return error.message;
    }
  }

  return "Terjadi kesalahan saat memuat transaksi.";
}

/* ---------- Local cache (ringkas) ---------- */

export const TRANSACTIONS_CACHE_KEY = "kasirpro:transactions-cache:v1";
export const TRANSACTION_DETAIL_CACHE_KEY = "kasirpro:transaction-detail-cache:v1";

const MAX_CACHED_TRANSACTIONS = 200;
const MAX_CACHED_DETAILS = 50;

type StoredTransactionsCache = {
  version: 1;
  savedAt: string;
  items: TransactionSummary[];
};

type StoredDetailRecord = {
  savedAt: string;
  detail?: TransactionDetail;
  receipt?: ReceiptData;
};

type StoredDetailCache = {
  version: 1;
  records: Record<string, StoredDetailRecord>;
};

function isSummaryLike(value: unknown): value is TransactionSummary {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<TransactionSummary>;
  return (
    typeof record.id === "string" &&
    typeof record.number === "string" &&
    typeof record.occurredAt === "string" &&
    (record.status === "completed" || record.status === "open" || record.status === "voided") &&
    typeof record.total === "number" &&
    Number.isFinite(record.total) &&
    typeof record.itemCount === "number" &&
    Number.isFinite(record.itemCount) &&
    Array.isArray(record.paymentMethods)
  );
}

function normalizeCachedSummary(item: TransactionSummary): TransactionSummary {
  return {
    ...item,
    syncState: "synced",
    isLocal: false,
    customerName: item.customerName ?? null,
    cashierName: item.cashierName ?? null,
    productCount:
      typeof item.productCount === "number" && Number.isFinite(item.productCount)
        ? Math.max(0, item.productCount)
        : 0,
    quantities: normalizeQuantities(item.quantities),
  };
}

function sortByNewest(items: TransactionSummary[]): TransactionSummary[] {
  return [...items].sort((a, b) => {
    const timeA = new Date(a.occurredAt).getTime();
    const timeB = new Date(b.occurredAt).getTime();
    return (Number.isNaN(timeB) ? 0 : timeB) - (Number.isNaN(timeA) ? 0 : timeA);
  });
}

export function loadTransactionsCache(): { items: TransactionSummary[]; savedAt: string | null } {
  const stored = readStorage<Partial<StoredTransactionsCache> | null>(
    TRANSACTIONS_CACHE_KEY,
    null,
  );
  if (!stored || stored.version !== 1 || !Array.isArray(stored.items)) {
    return { items: [], savedAt: null };
  }

  return {
    items: stored.items.filter(isSummaryLike).map(normalizeCachedSummary),
    savedAt: typeof stored.savedAt === "string" ? stored.savedAt : null,
  };
}

export function mergeTransactionsCache(incoming: TransactionSummary[]): void {
  if (incoming.length === 0) return;

  const existing = loadTransactionsCache().items;
  const byId = new Map<string, TransactionSummary>();
  for (const item of existing) byId.set(item.id, item);
  for (const item of incoming) byId.set(item.id, item);

  const next = sortByNewest([...byId.values()]).slice(0, MAX_CACHED_TRANSACTIONS);
  const payload: StoredTransactionsCache = {
    version: 1,
    savedAt: new Date().toISOString(),
    items: next,
  };
  writeStorage(TRANSACTIONS_CACHE_KEY, payload);
}

function loadDetailCache(): StoredDetailCache {
  const stored = readStorage<Partial<StoredDetailCache> | null>(
    TRANSACTION_DETAIL_CACHE_KEY,
    null,
  );
  if (!stored || stored.version !== 1 || !stored.records || typeof stored.records !== "object") {
    return { version: 1, records: {} };
  }
  return { version: 1, records: stored.records };
}

function saveDetailCache(cache: StoredDetailCache): void {
  const entries = Object.entries(cache.records)
    .sort(([, a], [, b]) => (b.savedAt ?? "").localeCompare(a.savedAt ?? ""))
    .slice(0, MAX_CACHED_DETAILS);
  writeStorage(TRANSACTION_DETAIL_CACHE_KEY, {
    version: 1,
    records: Object.fromEntries(entries),
  } satisfies StoredDetailCache);
}

function normalizeCachedDetail(detail: TransactionDetail | undefined): TransactionDetail | null {
  if (!detail) return null;
  const itemDiscountTotal =
    detail.itemDiscountTotal ??
    Math.max(0, (detail.discountTotal ?? 0) - (detail.orderDiscountAmount ?? 0));
  // Cache lama (sebelum fitur topping) tidak punya `modifiers` per item.
  const items = (Array.isArray(detail.items) ? detail.items : []).map((item) => ({
    ...item,
    modifiers: sanitizeModifiers(item.modifiers),
  }));
  return {
    ...detail,
    items,
    itemDiscountTotal,
    productCount:
      typeof detail.productCount === "number" && Number.isFinite(detail.productCount)
        ? detail.productCount
        : items.length,
    quantities: Array.isArray(detail.quantities)
      ? normalizeQuantities(detail.quantities)
      : quantitiesFromLines(items),
    voidedAt: detail.voidedAt ?? null,
    voidedByName: detail.voidedByName ?? null,
    voidReason: detail.voidReason ?? null,
  };
}

export function loadCachedDetail(id: string): {
  detail: TransactionDetail | null;
  savedAt: string | null;
} {
  const record = loadDetailCache().records[id];
  return {
    detail: normalizeCachedDetail(record?.detail),
    savedAt: record?.savedAt ?? null,
  };
}

export function saveCachedDetail(id: string, detail: TransactionDetail): void {
  const cache = loadDetailCache();
  cache.records[id] = { ...cache.records[id], savedAt: new Date().toISOString(), detail };
  saveDetailCache(cache);
}

export function loadCachedReceipt(id: string): {
  receipt: ReceiptData | null;
  savedAt: string | null;
} {
  const record = loadDetailCache().records[id];
  const receipt = record?.receipt ?? null;
  const detail = normalizeCachedDetail(receipt?.transaction);
  return {
    receipt:
      receipt && detail
        ? {
            ...receipt,
            watermark: normalizeReceiptWatermark(receipt.watermark),
            transaction: detail,
          }
        : null,
    savedAt: record?.savedAt ?? null,
  };
}

export function saveCachedReceipt(id: string, receipt: ReceiptData): void {
  const cache = loadDetailCache();
  cache.records[id] = { ...cache.records[id], savedAt: new Date().toISOString(), receipt };
  saveDetailCache(cache);
}

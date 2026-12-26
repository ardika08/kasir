import { apiRequest, type ApiItemModifier } from "./api";

export type OrderStatus = "new" | "processing" | "completed" | "cancelled";

export type PublicCatalogStore = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  logo_url: string | null;
  catalog_slug: string;
  whatsapp_number: string | null;
};

export type PublicCatalogProduct = {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  available: boolean;
  unit_name: string | null;
  unit_abbreviation: string | null;
  image_url: string | null;
  description: string | null;
  is_featured: boolean;
  sort_order: number;
  /** Grup pilihan produk (field publik). Tidak ada di server lama. */
  modifier_groups?: PublicModifierGroup[];
};

export type PublicModifierGroup = {
  id: string;
  name: string;
  min_select: number;
  max_select: number;
  /** Urutan grup pada produk ini. */
  sort_order: number;
  options: Array<{
    id: string;
    name: string;
    price: number;
    is_available: boolean;
    sort_order: number;
  }>;
};

export type PublicCatalogResponse = {
  data: {
    store: PublicCatalogStore;
    products: PublicCatalogProduct[];
  };
  meta: {
    count: number;
  };
};

export type ApiOrderItem = {
  id?: string;
  product_id: string | null;
  name: string;
  sku: string | null;
  unit: string | null;
  image_url: string | null;
  /** Harga efektif per unit (harga dasar + pilihan). */
  price: number;
  qty: number;
  subtotal: number;
  base_unit_price?: number | null;
  modifiers?: ApiItemModifier[];
  modifiers_total?: number;
};

export type ApiOrder = {
  id: string;
  store_id: string;
  order_number: string;
  status: OrderStatus;
  source: "catalog" | "whatsapp";
  buyer_name: string;
  buyer_phone: string;
  notes: string | null;
  subtotal: number;
  total: number;
  item_count: number;
  transaction_id: string | null;
  transaction_number?: string | null;
  placed_at: string | null;
  processed_at: string | null;
  created_at: string | null;
  items: ApiOrderItem[];
};

export type OrderListResponse = {
  data: ApiOrder[];
  meta: {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
    from: number | null;
    to: number | null;
  };
};

export type PublicOrderInput = {
  id?: string;
  buyer_name: string;
  buyer_phone: string;
  notes?: string | null;
  source?: "catalog" | "whatsapp";
  items: Array<{ product_id: string; qty: number; modifiers?: Array<{ option_id: string }> }>;
};

export type PublicOrderResponse = {
  data: ApiOrder;
  message: string;
};

export type CatalogSettingsPayload = {
  is_active: boolean;
  whatsapp_number?: string | null;
};

export type CatalogSettingsResponse = {
  data: {
    store_id: string;
    is_active: boolean;
    catalog_slug: string | null;
    whatsapp_number: string | null;
  };
  message: string;
};

export function fetchPublicCatalog(slug: string): Promise<PublicCatalogResponse> {
  return apiRequest<PublicCatalogResponse>(`/catalog/${encodeURIComponent(slug)}`, {
    auth: false,
    timeoutMs: 12_000,
  });
}

export function createPublicOrder(
  slug: string,
  input: PublicOrderInput,
): Promise<PublicOrderResponse> {
  return apiRequest<PublicOrderResponse>(`/catalog/${encodeURIComponent(slug)}/orders`, {
    method: "POST",
    body: input,
    auth: false,
    timeoutMs: 15_000,
  });
}

export function fetchOrders(params: {
  status?: OrderStatus;
  page?: number;
  perPage?: number;
} = {}): Promise<OrderListResponse> {
  const query = new URLSearchParams({
    per_page: String(params.perPage ?? 50),
  });
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));

  return apiRequest<OrderListResponse>(`/orders?${query.toString()}`);
}

export function fetchOrder(orderId: string): Promise<{ data: ApiOrder }> {
  return apiRequest<{ data: ApiOrder }>(
    `/orders/${encodeURIComponent(orderId)}`,
  );
}

export function updateOrderStatus(
  orderId: string,
  status: "processing" | "completed" | "cancelled",
): Promise<{ data: ApiOrder; message: string }> {
  return apiRequest<{ data: ApiOrder; message: string }>(
    `/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: "PATCH",
      body: { status },
    },
  );
}

export function updateCatalogSettings(
  input: CatalogSettingsPayload,
): Promise<CatalogSettingsResponse> {
  return apiRequest<CatalogSettingsResponse>("/catalog/settings", {
    method: "PATCH",
    body: { ...input },
  });
}

/** Satuan tampil produk katalog: singkatan bila ada, lalu nama satuan. */
export function catalogProductUnit(product: PublicCatalogProduct): string {
  return (product.unit_abbreviation || product.unit_name || "pcs").trim();
}

/** Subtotal satu baris mengikuti pembulatan server (Rupiah bulat): (dasar + pilihan) × qty. */
export function catalogLineSubtotal(
  product: PublicCatalogProduct,
  qty: number,
  modifiersTotal = 0,
): number {
  return Math.round((product.price + modifiersTotal) * qty);
}

const INDONESIAN_PHONE_PATTERN = /^(\+62|62|0)8[1-9][0-9]{6,11}$/;

/** Validasi nomor WhatsApp Indonesia, sama dengan aturan server. */
export function isValidIndonesianPhone(value: string): boolean {
  const compact = value.trim().replace(/[\s\-.]/g, "");
  return INDONESIAN_PHONE_PATTERN.test(compact);
}

/** Ubah nomor lokal 08... menjadi 628... untuk tautan wa.me. */
export function toWhatsAppDigits(phone: string | null | undefined): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  return digits;
}

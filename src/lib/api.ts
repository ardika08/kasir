import {
  confirmSessionValid,
  getAuthToken,
  markSessionExpired,
  setDeviceDisabled,
  type AuthStore,
  type AuthUser,
} from "./auth-session";
import { getDeviceId, getDeviceIdentity } from "./device-identity";

const DEFAULT_TIMEOUT_MS = 10_000;

function normalizeBaseUrl(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "/api";
  return trimmed.replace(/\/+$/, "");
}

export const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_URL as string | undefined);

export type ApiErrorKind =
  | "offline"
  | "timeout"
  | "network"
  | "validation"
  | "server"
  | "client"
  | "unauthorized"
  | "forbidden"
  | "device_disabled"
  | "rate_limited";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly errors: Record<string, string[]>;
  /** Detik dari header Retry-After pada balasan 429. */
  readonly retryAfter: number | null;

  constructor(
    kind: ApiErrorKind,
    message: string,
    options?: {
      status?: number | null;
      errors?: Record<string, string[]>;
      retryAfter?: number | null;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = options?.status ?? null;
    this.errors = options?.errors ?? {};
    this.retryAfter = options?.retryAfter ?? null;
  }
}

export type ApiProduct = {
  id: string;
  store_id: string;
  unit_id?: string | null;
  unit_name?: string | null;
  unit_abbreviation?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  /** Teks kategori lama (sebelum ada kategori toko); hanya dibaca bila category_id kosong. */
  category?: string | null;
  supplier_id?: string | null;
  supplier_name?: string | null;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  price: number;
  cost_price?: number | null;
  stock: number;
  min_stock: number;
  image_url?: string | null;
  is_active: boolean;
  is_sample: boolean;
  /** Id grup pilihan yang tertempel, urut sesuai urutan di produk. Tidak ada di server lama. */
  modifier_group_ids?: string[];
  created_at?: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
};

export type ApiModifierOption = {
  id: string;
  modifier_group_id?: string;
  name: string;
  price: number;
  is_available: boolean;
  sort_order: number;
  updated_at?: string | null;
};

export type ApiModifierGroup = {
  id: string;
  store_id?: string;
  name: string;
  min_select: number;
  max_select: number;
  sort_order: number;
  is_sample?: boolean;
  options: ApiModifierOption[];
  product_ids?: string[];
  created_at?: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
};

/** Item `modifiers[]` di request transaksi/open bill (snapshot lengkap untuk sinkron offline). */
export type ApiItemModifierInput = {
  option_id: string;
  group_id: string;
  option_name?: string;
  group_name?: string;
  price?: number;
};

/** Snapshot pilihan di respons item transaksi/open bill/pesanan. */
export type ApiItemModifier = {
  group_id: string | null;
  group_name: string;
  option_id: string | null;
  option_name: string;
  price: number;
};

export type SyncPushModifierGroup = {
  id: string;
  /** Wajib untuk upsert penuh grup baru; absen = upsert khusus urutan. */
  name?: string;
  /** Absen = tidak diubah (upsert khusus urutan tidak mengirimnya). */
  min_select?: number;
  max_select?: number;
  sort_order?: number;
  /** Dikirim = sinkron penuh opsi; absen = opsi tidak diubah. */
  options?: Array<{
    id: string;
    name: string;
    price: number;
    /** Absen = server mempertahankan status opsi lama (opsi baru: tersedia). */
    is_available?: boolean;
    sort_order: number;
  }>;
  product_ids?: string[];
};

export type ApiUnit = {
  id: string;
  store_id?: string;
  name: string;
  abbreviation: string;
  is_default: boolean;
  updated_at?: string | null;
};

export type ApiCategory = {
  id: string;
  store_id?: string;
  name: string;
  sort_order: number;
  products_count?: number;
  updated_at?: string | null;
};

export type ApiSupplier = {
  id: string;
  store_id: string;
  name: string;
  contact?: string | null;
  notes?: string | null;
  is_default: boolean;
  updated_at?: string | null;
  deleted_at?: string | null;
};

export type ApiStockMovement = {
  id: string;
  store_id?: string;
  product_id: string;
  type: string;
  quantity: number;
  stock_before?: number;
  stock_after?: number;
  notes?: string | null;
  occurred_at?: string | null;
  created_at?: string | null;
};

export type SyncPushCategory = {
  id: string;
  name: string;
  sort_order?: number;
};

export type SyncPushUnit = {
  id: string;
  name: string;
  abbreviation: string;
  is_default?: boolean;
};

export type SyncPushSupplier = {
  id: string;
  name: string;
  contact?: string | null;
  notes?: string | null;
};

export type SyncPushProduct = {
  id: string;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  unit_id?: string | null;
  category_id?: string | null;
  /** Hanya untuk produk lama yang kategorinya belum jadi kategori toko. */
  category?: string | null;
  supplier_id?: string | null;
  price: number;
  cost_price?: number;
  stock?: number;
  min_stock?: number;
  image_url?: string | null;
  is_active?: boolean;
  /** Absen = tidak diubah; [] = lepas semua grup. */
  modifier_group_ids?: string[];
};

export type SyncPushStockMovement = {
  id: string;
  product_id: string;
  type: "restock" | "adjustment";
  quantity: number;
  notes?: string | null;
  occurred_at?: string | null;
};

export type SyncPushTransaction = {
  id: string;
  open_bill_id?: string;
  order_id?: string;
  transaction_number?: string;
  occurred_at?: string;
  source?: "pos" | "wa_order" | "open_bill";
  customer_name?: string;
  cashier_name?: string;
  user_id?: number;
  items: Array<{
    product_id: string;
    qty: number;
    unit_price?: number;
    unit_name?: string;
    discount?: { type: string; value: number };
    modifiers?: ApiItemModifierInput[];
  }>;
  order_discount?: { type: string; value: number };
  payments: Array<{
    method: "cash" | "qris" | "transfer" | "card";
    amount: number;
    tendered_amount?: number;
    change_amount?: number;
  }>;
};

export type SyncPushOpenBill = {
  id: string;
  customer_name?: string | null;
  items: Array<{
    product_id: string;
    qty: number;
    unit_price?: number;
    unit_name?: string;
    discount?: { type: string; value: number };
    modifiers?: ApiItemModifierInput[];
  }>;
  order_discount?: { type: string; value: number };
};

export type SyncPushRequest = {
  transactions?: SyncPushTransaction[];
  open_bills?: SyncPushOpenBill[];
  deleted_open_bills?: string[];
  categories?: SyncPushCategory[];
  deleted_categories?: string[];
  units?: SyncPushUnit[];
  deleted_units?: string[];
  suppliers?: SyncPushSupplier[];
  products?: SyncPushProduct[];
  deleted_products?: string[];
  deleted_suppliers?: string[];
  stock_movements?: SyncPushStockMovement[];
  modifier_groups?: SyncPushModifierGroup[];
  deleted_modifier_groups?: string[];
};

export type SyncPushResponse = {
  data: {
    transactions?: Array<{
      id: string;
      transaction_number: string;
      status: "created" | "existing";
    }>;
    open_bills?: Array<{
      id: string;
      status: "created" | "updated" | "existing";
    }>;
    deleted_open_bills?: Array<{
      id: string;
      status: "deleted" | "existing" | "missing";
    }>;
    categories?: Array<{ id: string; status: string }>;
    deleted_categories?: Array<{ id: string; status: string }>;
    units?: Array<{ id: string; status: string }>;
    deleted_units?: Array<{ id: string; status: string }>;
    suppliers?: Array<{ id: string; status: string }>;
    products?: Array<{ id: string; status: string }>;
    deleted_products?: Array<{ id: string; status: string }>;
    deleted_suppliers?: Array<{ id: string; status: string }>;
    stock_movements?: Array<{ id: string; status: string }>;
    modifier_groups?: Array<{ id: string; status: string }>;
    deleted_modifier_groups?: Array<{ id: string; status: string }>;
  };
  meta: {
    server_time: string;
    created: number;
    updated: number;
    existing: number;
    deleted: number;
  };
};

export type ApiOpenBillItem = {
  id?: string;
  product_id?: string | null;
  product_name?: string | null;
  sku?: string | null;
  unit_name?: string | null;
  qty: number;
  unit_price?: number;
  gross_amount?: number;
  discount_type?: string | null;
  discount_value?: number | null;
  discount_amount?: number;
  subtotal?: number;
  base_unit_price?: number | null;
  modifiers?: ApiItemModifier[];
  modifiers_total?: number;
};

export type ApiOpenBill = {
  id: string;
  store_id?: string;
  user_id?: string | null;
  customer_name?: string | null;
  subtotal?: number;
  item_discount_total?: number;
  order_discount_amount?: number;
  order_discount_type?: string | null;
  order_discount_value?: number | null;
  discount_total?: number;
  total: number;
  status: string;
  completed_transaction_id?: string | null;
  is_sample?: boolean;
  item_count?: number;
  created_at?: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
  items?: ApiOpenBillItem[];
};

export type SyncPullResponse = {
  data: {
    /** Tidak ada bila server belum menjalankan migrasi kategori. */
    categories?: ApiCategory[];
    units: ApiUnit[];
    suppliers: ApiSupplier[];
    products: ApiProduct[];
    stock_movements: ApiStockMovement[];
    /** Tidak ada bila server belum mendukung grup pilihan. */
    modifier_groups?: ApiModifierGroup[];
    deleted_modifier_groups?: string[];
    open_bills: ApiOpenBill[];
    transactions: unknown[];
  };
  meta: {
    since?: string | null;
    next_cursor?: string | null;
    server_time: string;
    limit: number;
    has_more: boolean;
    counts: Record<string, number>;
  };
};

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
  /** false untuk endpoint publik/login: tanpa token dan tanpa menandai sesi kedaluwarsa. */
  auth?: boolean;
};

export type LoginResponse = {
  data: {
    token: string;
    token_type: string;
    token_expires_at?: string;
    user: AuthUser;
    store: AuthStore;
  };
};

export type MeResponse = {
  data: {
    user: AuthUser;
    store: AuthStore;
  };
};

export type ProductResponse = {
  data: ApiProduct;
};

export function uploadProductPhoto(productId: string, file: File): Promise<ProductResponse> {
  const body = new FormData();
  body.append("photo", file);

  return apiRequest<ProductResponse>(`/products/${encodeURIComponent(productId)}/photo`, {
    method: "POST",
    body,
    timeoutMs: 30_000,
  });
}

export function deleteProductPhoto(productId: string): Promise<ProductResponse> {
  return apiRequest<ProductResponse>(
    `/products/${encodeURIComponent(productId)}/photo`,
    { method: "DELETE", timeoutMs: 15_000 },
  );
}

function extractValidationErrors(payload: unknown): Record<string, string[]> {
  if (!payload || typeof payload !== "object") return {};
  const errors = (payload as { errors?: unknown }).errors;
  if (!errors || typeof errors !== "object") return {};

  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(errors as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      result[key] = value.map((entry) => String(entry));
    } else if (typeof value === "string") {
      result[key] = [value];
    }
  }
  return result;
}

function messageFromPayload(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object") {
    const record = payload as { message?: unknown; errors?: unknown };
    const errors = extractValidationErrors(payload);
    const firstError = Object.values(errors)[0]?.[0];
    if (firstError) return firstError;
    if (typeof record.message === "string" && record.message.trim() !== "") {
      return record.message;
    }
  }
  return fallback;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const useAuth = options.auth !== false;
  const token = useAuth ? getAuthToken() : null;
  const deviceId = getDeviceId();

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    clearTimeout(timer);
    throw new ApiError("offline", "Perangkat sedang offline.");
  }

  const formData =
    typeof FormData !== "undefined" && options.body instanceof FormData ? options.body : null;
  const requestBody: BodyInit | undefined =
    options.body === undefined ? undefined : (formData ?? JSON.stringify(options.body));

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(deviceId ? { "X-Device-Id": deviceId } : {}),
        ...(options.body !== undefined && formData === null
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: requestBody,
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("timeout", "Server tidak merespons. Coba lagi nanti.");
    }
    throw new ApiError("network", "Tidak dapat terhubung ke server.");
  }

  clearTimeout(timer);

  let payload: unknown = null;
  const text = await response.text();
  if (text !== "") {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (response.ok) {
    // Semua rute terautentikasi berada di balik auth:sanctum + device: balasan 2xx
    // untuk token sesi aktif membuktikan token masih berlaku.
    if (useAuth) confirmSessionValid(token);
    return payload as T;
  }

  const payloadCode =
    payload && typeof payload === "object" && typeof (payload as { code?: unknown }).code === "string"
      ? (payload as { code: string }).code
      : null;

  if (response.status === 423 && payloadCode === "device_disabled") {
    const message = messageFromPayload(payload, "Perangkat dinonaktifkan, hubungi pemilik.");
    // Data lokal tidak dihapus; cukup tandai perangkat nonaktif dan hentikan sinkron.
    if (useAuth) setDeviceDisabled(true);
    throw new ApiError("device_disabled", message, { status: response.status });
  }

  if (response.status === 422) {
    throw new ApiError("validation", messageFromPayload(payload, "Data tidak valid."), {
      status: response.status,
      errors: extractValidationErrors(payload),
    });
  }

  if (response.status === 401 && useAuth) {
    // Jangan hapus antrean/keranjang/open bill: cukup tandai perlu masuk lagi.
    // Abaikan 401 milik token lama bila pengguna sudah masuk dengan token baru.
    if (token === getAuthToken()) markSessionExpired();
    throw new ApiError("unauthorized", messageFromPayload(payload, "Sesi berakhir. Silakan masuk lagi."), {
      status: response.status,
    });
  }

  if (response.status === 403) {
    throw new ApiError("forbidden", messageFromPayload(payload, "Anda tidak memiliki izin untuk tindakan ini."), {
      status: response.status,
    });
  }

  if (response.status === 429) {
    const retryAfterHeader = response.headers.get("Retry-After");
    const parsedRetryAfter = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : Number.NaN;
    const retryAfter =
      Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0 ? parsedRetryAfter : null;

    throw new ApiError(
      "rate_limited",
      messageFromPayload(payload, "Terlalu banyak permintaan. Coba lagi sebentar lagi."),
      { status: response.status, retryAfter },
    );
  }

  if (response.status >= 500) {
    // Proxy Vite membalas 500 tanpa body saat backend mati; itu "tidak terjangkau",
    // bukan server yang sedang bermasalah.
    if (payload === null) {
      throw new ApiError("network", "Server tidak dapat dijangkau. Pastikan backend berjalan.", {
        status: response.status,
      });
    }

    throw new ApiError("server", messageFromPayload(payload, "Server sedang bermasalah."), {
      status: response.status,
    });
  }

  throw new ApiError("client", messageFromPayload(payload, "Permintaan ditolak server."), {
    status: response.status,
  });
}

export async function loginRequest(
  email: string,
  password: string,
  deviceName?: string,
): Promise<LoginResponse> {
  const identity = getDeviceIdentity();
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: {
      email,
      password,
      device_name: deviceName ?? identity.name,
      device_id: identity.id,
      device_type: identity.type,
      device_os: identity.os,
      device_browser: identity.browser,
    },
    auth: false,
    timeoutMs: 15_000,
  });
}

export type RegisterInput = {
  name: string;
  storeName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  website?: string;
  /** Token Cloudflare Turnstile; tidak dikirim bila kosong (site key tidak diatur). */
  turnstileToken?: string | null;
};

export async function registerRequest(input: RegisterInput): Promise<LoginResponse> {
  const identity = getDeviceIdentity();
  return apiRequest<LoginResponse>("/auth/register", {
    method: "POST",
    body: {
      name: input.name,
      store_name: input.storeName,
      email: input.email,
      password: input.password,
      password_confirmation: input.passwordConfirmation,
      website: input.website ?? "",
      device_name: identity.name,
      device_id: identity.id,
      device_type: identity.type,
      device_os: identity.os,
      device_browser: identity.browser,
      ...(input.turnstileToken ? { cf_turnstile_token: input.turnstileToken } : {}),
    },
    auth: false,
    timeoutMs: 15_000,
  });
}

export type MessageResponse = { message: string };

export function forgotPasswordRequest(
  email: string,
  turnstileToken?: string | null,
): Promise<MessageResponse> {
  return apiRequest<MessageResponse>("/auth/forgot-password", {
    method: "POST",
    body: { email, ...(turnstileToken ? { cf_turnstile_token: turnstileToken } : {}) },
    auth: false,
    timeoutMs: 15_000,
  });
}

export function resetPasswordRequest(input: {
  email: string;
  token: string;
  password: string;
  passwordConfirmation: string;
}): Promise<MessageResponse> {
  return apiRequest<MessageResponse>("/auth/reset-password", {
    method: "POST",
    body: {
      email: input.email,
      token: input.token,
      password: input.password,
      password_confirmation: input.passwordConfirmation,
    },
    auth: false,
    timeoutMs: 15_000,
  });
}

export function resendVerificationRequest(): Promise<MessageResponse> {
  return apiRequest<MessageResponse>("/auth/email/resend", {
    method: "POST",
    timeoutMs: 15_000,
  });
}

export async function fetchMe(): Promise<MeResponse> {
  return apiRequest<MeResponse>("/auth/me");
}

export async function logoutRequest(): Promise<void> {
  await apiRequest<{ message: string }>("/auth/logout", { method: "POST", timeoutMs: 6_000 });
}

export type ChangePasswordResponse = { message: string };

export function changePasswordRequest(
  currentPassword: string,
  newPassword: string,
  confirmation: string,
): Promise<ChangePasswordResponse> {
  return apiRequest<ChangePasswordResponse>("/auth/password", {
    method: "POST",
    body: {
      current_password: currentPassword,
      password: newPassword,
      password_confirmation: confirmation,
    },
    timeoutMs: 15_000,
  });
}

export function syncPush(body: SyncPushRequest): Promise<SyncPushResponse> {
  return apiRequest<SyncPushResponse>("/sync/push", { method: "POST", body });
}

export function syncPull(params: {
  since?: string;
  limit?: number;
} = {}): Promise<SyncPullResponse> {
  const query = new URLSearchParams();
  if (params.since) query.set("since", params.since);
  if (params.limit) query.set("limit", String(params.limit));
  return apiRequest<SyncPullResponse>(`/sync/pull?${query.toString()}`);
}

/** Tandai opsi pilihan habis/tersedia (kasir boleh; hanya online). */
export function updateModifierOptionAvailability(
  optionId: string,
  isAvailable: boolean,
): Promise<{ data: ApiModifierOption }> {
  return apiRequest<{ data: ApiModifierOption }>(
    `/modifier-options/${encodeURIComponent(optionId)}/availability`,
    { method: "PATCH", body: { is_available: isAvailable }, timeoutMs: 10_000 },
  );
}

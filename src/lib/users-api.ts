import type { StoreUser, UserRole, UserStatus } from "../data/users";
import { ApiError, apiRequest } from "./api";

export type ApiStoreUser = {
  id: number;
  store_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  last_active_at: string | null;
  created_at: string | null;
  updated_at?: string | null;
};

export type CreateUserInput = {
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  password: string;
};

export type UpdateUserInput = {
  name?: string;
  phone?: string;
  role?: UserRole;
};

const validRoles: UserRole[] = ["owner", "admin", "cashier", "warehouse"];

export function mapApiStoreUser(api: ApiStoreUser, currentUserId?: number | string): StoreUser {
  const role = validRoles.includes(api.role) ? api.role : "cashier";
  const status: UserStatus =
    api.status === "active" || api.status === "invited" || api.status === "inactive"
      ? api.status
      : "inactive";

  return {
    id: String(api.id),
    name: api.name,
    email: api.email,
    phone: api.phone ?? "",
    role,
    status,
    joinedAt: api.created_at ?? "",
    lastActiveAt: api.last_active_at ?? null,
    isCurrentUser:
      currentUserId !== undefined && String(currentUserId) === String(api.id),
  };
}

export function describeUserError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case "offline":
        return "Perangkat sedang offline. Data pengguna tidak dapat dimuat.";
      case "timeout":
      case "network":
        return "Server tidak dapat dijangkau. Coba lagi nanti.";
      case "server":
        return "Server sedang bermasalah. Coba lagi nanti.";
      case "unauthorized":
        return "Sesi berakhir. Silakan masuk lagi.";
      case "forbidden":
        return error.message || "Hanya pemilik toko yang dapat mengelola pengguna.";
      default:
        return error.message;
    }
  }

  return "Gagal memproses data pengguna.";
}

export async function fetchUsers(): Promise<ApiStoreUser[]> {
  const response = await apiRequest<{ data: ApiStoreUser[] }>("/users");
  return Array.isArray(response.data) ? response.data : [];
}

export async function createUser(input: CreateUserInput): Promise<ApiStoreUser> {
  const response = await apiRequest<{ data: ApiStoreUser }>("/users", {
    method: "POST",
    body: input,
  });
  return response.data;
}

export async function updateUser(id: string, input: UpdateUserInput): Promise<ApiStoreUser> {
  const response = await apiRequest<{ data: ApiStoreUser }>(
    `/users/${encodeURIComponent(id)}`,
    { method: "PATCH", body: input },
  );
  return response.data;
}

export async function deactivateUser(id: string): Promise<ApiStoreUser> {
  const response = await apiRequest<{ data: ApiStoreUser }>(
    `/users/${encodeURIComponent(id)}/deactivate`,
    { method: "POST" },
  );
  return response.data;
}

export async function activateUser(id: string): Promise<ApiStoreUser> {
  const response = await apiRequest<{ data: ApiStoreUser }>(
    `/users/${encodeURIComponent(id)}/activate`,
    { method: "POST" },
  );
  return response.data;
}

export async function resetUserPassword(id: string, password: string): Promise<void> {
  await apiRequest<{ message: string }>(
    `/users/${encodeURIComponent(id)}/reset-password`,
    { method: "POST", body: { password } },
  );
}

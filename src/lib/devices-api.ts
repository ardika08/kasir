import type { DeviceType, StoreDevice } from "../data/devices";
import { ApiError, apiRequest } from "./api";

export type ApiDeviceUser = {
  id: number;
  name: string;
  role: string;
  status: string;
};

export type ApiDevice = {
  id: string;
  store_id: string;
  name: string;
  type: string;
  os: string | null;
  browser: string | null;
  status: string;
  user_id: number | null;
  user: ApiDeviceUser | null;
  last_active_at: string | null;
  created_at: string | null;
  updated_at?: string | null;
  is_current: boolean;
};

export type UpdateDeviceInput = {
  name?: string;
  user_id?: number | null;
};

const validTypes: DeviceType[] = ["desktop", "tablet", "phone", "printer"];

export function mapApiDevice(api: ApiDevice): StoreDevice {
  const type = validTypes.includes(api.type as DeviceType) ? (api.type as DeviceType) : "desktop";

  return {
    id: api.id,
    name: api.name,
    type,
    os: api.os ?? "",
    browser: api.browser ?? "",
    assignedUserId: api.user_id === null ? null : String(api.user_id),
    assignedUserName: api.user?.name ?? "Belum ditugaskan",
    status: api.status === "active" ? "active" : "inactive",
    lastActiveAt: api.last_active_at ?? null,
    registeredAt: api.created_at ?? "",
    isCurrentDevice: Boolean(api.is_current),
  };
}

export function describeDeviceError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case "offline":
        return "Perangkat sedang offline. Data perangkat tidak dapat dimuat.";
      case "timeout":
      case "network":
        return "Server tidak dapat dijangkau. Coba lagi nanti.";
      case "server":
        return "Server sedang bermasalah. Coba lagi nanti.";
      case "unauthorized":
        return "Sesi berakhir. Silakan masuk lagi.";
      case "forbidden":
        return error.message || "Hanya pemilik toko yang dapat mengelola perangkat.";
      case "device_disabled":
        return error.message || "Perangkat dinonaktifkan, hubungi pemilik.";
      default:
        return error.message;
    }
  }

  return "Gagal memproses data perangkat.";
}

export async function fetchDevices(): Promise<ApiDevice[]> {
  const response = await apiRequest<{ data: ApiDevice[] }>("/devices");
  return Array.isArray(response.data) ? response.data : [];
}

export async function updateDevice(id: string, input: UpdateDeviceInput): Promise<ApiDevice> {
  const response = await apiRequest<{ data: ApiDevice }>(
    `/devices/${encodeURIComponent(id)}`,
    { method: "PATCH", body: input },
  );
  return response.data;
}

export async function deactivateDevice(id: string): Promise<ApiDevice> {
  const response = await apiRequest<{ data: ApiDevice }>(
    `/devices/${encodeURIComponent(id)}/deactivate`,
    { method: "POST" },
  );
  return response.data;
}

export async function activateDevice(id: string): Promise<ApiDevice> {
  const response = await apiRequest<{ data: ApiDevice }>(
    `/devices/${encodeURIComponent(id)}/activate`,
    { method: "POST" },
  );
  return response.data;
}

export async function deleteDevice(id: string): Promise<void> {
  await apiRequest<{ message: string }>(`/devices/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export type DeviceType = "tablet" | "phone" | "desktop" | "printer";
export type DeviceStatus = "active" | "idle" | "offline";

export type StoreDevice = {
  id: string;
  name: string;
  type: DeviceType;
  os: string;
  browser: string;
  assignedUserName: string;
  status: DeviceStatus;
  lastActiveAt: string | null;
  registeredAt: string;
  isCurrentDevice?: boolean;
};

export const deviceTypeLabels: Record<DeviceType, string> = {
  tablet: "Tablet",
  phone: "Ponsel",
  desktop: "Komputer",
  printer: "Printer",
};

export const mockDevices: StoreDevice[] = [
  {
    id: "dev-current",
    name: "Komputer Pemilik",
    type: "desktop",
    os: "Windows 11",
    browser: "Chrome",
    assignedUserName: "Ardika Yudha",
    status: "active",
    lastActiveAt: "2026-10-19T08:55:00+07:00",
    registeredAt: "2025-01-12T08:00:00+07:00",
    isCurrentDevice: true,
  },
  {
    id: "dev-kasir-depan",
    name: "Tablet Kasir Depan",
    type: "tablet",
    os: "Android 14",
    browser: "Chrome",
    assignedUserName: "Budi Santoso",
    status: "active",
    lastActiveAt: "2026-10-19T08:50:00+07:00",
    registeredAt: "2025-02-10T09:30:00+07:00",
  },
  {
    id: "dev-kasir-cadangan",
    name: "Ponsel Kasir Cadangan",
    type: "phone",
    os: "Android 13",
    browser: "Chrome",
    assignedUserName: "Rina Wati",
    status: "idle",
    lastActiveAt: "2026-10-18T18:20:00+07:00",
    registeredAt: "2026-01-15T11:10:00+07:00",
  },
  {
    id: "dev-gudang",
    name: "Tablet Gudang",
    type: "tablet",
    os: "Android 12",
    browser: "Chrome",
    assignedUserName: "Joko Prasetyo",
    status: "offline",
    lastActiveAt: "2026-10-16T15:40:00+07:00",
    registeredAt: "2026-10-17T11:25:00+07:00",
  },
];

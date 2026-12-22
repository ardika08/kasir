export type DeviceType = "tablet" | "phone" | "desktop" | "printer";
export type DeviceStatus = "active" | "inactive";

export type StoreDevice = {
  id: string;
  name: string;
  type: DeviceType;
  os: string;
  browser: string;
  assignedUserId: string | null;
  assignedUserName: string;
  status: DeviceStatus;
  lastActiveAt: string | null;
  registeredAt: string;
  isCurrentDevice: boolean;
};

export const deviceTypeLabels: Record<DeviceType, string> = {
  tablet: "Tablet",
  phone: "Ponsel",
  desktop: "Komputer",
  printer: "Printer",
};

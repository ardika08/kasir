import { mockDevices, type StoreDevice } from "../data/devices";
import { readStorage, writeStorage } from "./storage";

export const DEVICES_STORAGE_KEY = "kasirpro:devices:v1";

type StoredDevices = {
  version: 1;
  devices: StoreDevice[];
};

export function loadDevices(): StoreDevice[] {
  const stored = readStorage<Partial<StoredDevices> | null>(
    DEVICES_STORAGE_KEY,
    null,
  );

  if (!stored || stored.version !== 1 || !Array.isArray(stored.devices)) {
    return mockDevices;
  }

  return stored.devices.filter(
    (device) =>
      device !== null &&
      typeof device === "object" &&
      typeof device.id === "string" &&
      typeof device.name === "string",
  );
}

export function saveDevices(devices: StoreDevice[]): void {
  const payload: StoredDevices = { version: 1, devices };
  writeStorage(DEVICES_STORAGE_KEY, payload);
}

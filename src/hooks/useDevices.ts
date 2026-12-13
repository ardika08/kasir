import { useEffect, useState } from "react";
import type { StoreDevice } from "../data/devices";
import { loadDevices, saveDevices } from "../lib/device-storage";

export function useDevices() {
  const [devices, setDevices] = useState<StoreDevice[]>(() => loadDevices());

  useEffect(() => {
    saveDevices(devices);
  }, [devices]);

  return { devices, setDevices };
}

import { useCallback, useEffect, useState } from "react";
import type { StoreDevice } from "../data/devices";
import {
  activateDevice as activateDeviceRequest,
  deactivateDevice as deactivateDeviceRequest,
  deleteDevice as deleteDeviceRequest,
  describeDeviceError,
  fetchDevices,
  mapApiDevice,
  updateDevice as updateDeviceRequest,
  type UpdateDeviceInput,
} from "../lib/devices-api";

export function useDevices() {
  const [devices, setDevices] = useState<StoreDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const apiDevices = await fetchDevices();
      setDevices(apiDevices.map(mapApiDevice));
    } catch (loadError) {
      setError(describeDeviceError(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const replaceDevice = useCallback((apiDevice: Parameters<typeof mapApiDevice>[0]) => {
    const mapped = mapApiDevice(apiDevice);
    setDevices((current) =>
      current.map((device) => (device.id === mapped.id ? mapped : device)),
    );
  }, []);

  const saveDevice = useCallback(
    async (id: string, input: UpdateDeviceInput) => {
      const apiDevice = await updateDeviceRequest(id, input);
      replaceDevice(apiDevice);
    },
    [replaceDevice],
  );

  const deactivateDevice = useCallback(
    async (id: string) => {
      const apiDevice = await deactivateDeviceRequest(id);
      replaceDevice(apiDevice);
    },
    [replaceDevice],
  );

  const activateDevice = useCallback(
    async (id: string) => {
      const apiDevice = await activateDeviceRequest(id);
      replaceDevice(apiDevice);
    },
    [replaceDevice],
  );

  const deleteDevice = useCallback(async (id: string) => {
    await deleteDeviceRequest(id);
    setDevices((current) => current.filter((device) => device.id !== id));
  }, []);

  return {
    devices,
    loading,
    error,
    reload,
    saveDevice,
    deactivateDevice,
    activateDevice,
    deleteDevice,
  };
}

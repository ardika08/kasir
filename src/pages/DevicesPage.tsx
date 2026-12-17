import { useEffect, useMemo, useState } from "react";
import { Clock3, Info, Monitor, MonitorSmartphone, Pencil, Printer, Smartphone, Tablet, UserRound, Wifi, WifiOff } from "lucide-react";
import DeviceFormModal from "../components/devices/DeviceFormModal";
import Toast from "../components/ui/Toast";
import { deviceTypeLabels, type DeviceStatus, type DeviceType, type StoreDevice } from "../data/devices";
import { useDevices } from "../hooks/useDevices";
import { useUsers } from "../hooks/useUsers";
import { formatDateTime, formatNumber } from "../lib/format";

const typeIcons: Record<DeviceType, typeof Monitor> = {
  desktop: Monitor,
  tablet: Tablet,
  phone: Smartphone,
  printer: Printer,
};

const statusTextClass: Record<DeviceStatus, string> = {
  active: "text-success",
  idle: "text-warning",
  offline: "text-muted",
};

const statusLabel: Record<DeviceStatus, string> = {
  active: "Online",
  idle: "Siaga",
  offline: "Offline",
};

const statusOrder: Record<DeviceStatus, number> = { active: 0, idle: 1, offline: 2 };

function lastActiveLabel(device: StoreDevice): string {
  if (device.status === "offline") {
    return device.lastActiveAt ? `Terakhir aktif ${formatDateTime(device.lastActiveAt)}` : "Belum pernah aktif";
  }
  if (device.status === "idle") {
    return device.lastActiveAt ? `Terakhir aktif ${formatDateTime(device.lastActiveAt)}` : "Belum pernah aktif";
  }
  return "Aktif sekarang";
}

function deviceMeta(device: StoreDevice): string {
  return `${deviceTypeLabels[device.type]} · ${device.os} · ${device.browser}`;
}

export default function DevicesPage() {
  const { devices, setDevices } = useDevices();
  const { users } = useUsers();
  const [editingDevice, setEditingDevice] = useState<StoreDevice | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSaveDevice = (values: { name: string; assignedUserName: string }) => {
    if (!editingDevice) return;
    setDevices((current) =>
      current.map((device) =>
        device.id === editingDevice.id
          ? { ...device, name: values.name, assignedUserName: values.assignedUserName }
          : device,
      ),
    );
    setEditingDevice(null);
    setToast("Perangkat berhasil diperbarui.");
  };

  const sorted = useMemo(
    () =>
      [...devices].sort(
        (a, b) =>
          Number(Boolean(b.isCurrentDevice)) - Number(Boolean(a.isCurrentDevice)) ||
          statusOrder[a.status] - statusOrder[b.status] ||
          a.name.localeCompare(b.name),
      ),
    [devices],
  );

  const online = devices.filter((device) => device.status === "active").length;
  const idle = devices.filter((device) => device.status === "idle").length;
  const offline = devices.filter((device) => device.status === "offline").length;

  const stats = [
    { key: "total", label: "Total Perangkat", value: formatNumber(devices.length), helper: "terhubung ke toko", icon: MonitorSmartphone },
    { key: "online", label: "Online", value: formatNumber(online), helper: "sedang dipakai", icon: Wifi },
    { key: "idle", label: "Siaga", value: formatNumber(idle), helper: "menunggu sesi", icon: Clock3 },
    { key: "offline", label: "Offline", value: formatNumber(offline), helper: "tidak terhubung", icon: WifiOff },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Perangkat Kasir</h1>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">
            Pantau perangkat yang memakai akun toko dan kapan terakhir aktif.
          </p>
        </div>
      </div>

      <section aria-label="Ringkasan perangkat" className="grid grid-cols-2 divide-x divide-y divide-line border-y border-line sm:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.key} className="min-w-0 px-3 py-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted">
                <Icon className="size-4 shrink-0" aria-hidden />
                {stat.label}
              </p>
              <p className="mt-1 truncate text-[22px] font-bold leading-tight tabular">{stat.value}</p>
              <p className="mt-0.5 truncate text-[13px] text-muted">{stat.helper}</p>
            </div>
          );
        })}
      </section>

      <div className="flex items-start gap-2.5 rounded-[6px] border border-line bg-surface px-3.5 py-3">
        <Info className="mt-0.5 size-4 shrink-0 text-brand" />
        <p className="text-[13px] leading-relaxed text-muted">
          Setiap perangkat memiliki sesi sendiri. Data transaksi tetap tersimpan lokal dan disinkronkan otomatis saat online.
        </p>
      </div>

      <section aria-label="Daftar perangkat" className="flex flex-col border-t border-line">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold">Daftar Perangkat</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {formatNumber(devices.length)} perangkat terdaftar
            </p>
          </div>
          <span className="text-[13px] font-medium text-muted">{online} online</span>
        </div>

        {sorted.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <MonitorSmartphone className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">Belum ada perangkat</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Perangkat yang memakai akun toko akan muncul di sini.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-line text-[13px] font-semibold text-muted">
                    <th className="px-4 py-2.5 font-semibold">Perangkat</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">Ditugaskan ke</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Terakhir aktif</th>
                    <th className="w-12 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sorted.map((device) => {
                    const Icon = typeIcons[device.type];
                    return (
                      <tr key={device.id} className="transition-colors hover:bg-surface-muted/60">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={[
                                "grid size-10 shrink-0 place-items-center rounded-[6px] text-[13px] font-bold",
                                device.isCurrentDevice ? "bg-brand text-on-brand" : "border border-line text-muted",
                              ].join(" ")}
                            >
                              <Icon className="size-5" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <p className="truncate text-[15px] font-semibold">{device.name}</p>
                                {device.isCurrentDevice && (
                                  <span className="rounded-[4px] bg-brand-soft px-1.5 py-0.5 text-[12px] font-semibold text-brand">Perangkat ini</span>
                                )}
                              </div>
                              <p className="truncate text-[13px] text-muted">{deviceMeta(device)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`text-[13px] font-semibold ${statusTextClass[device.status]}`}>{statusLabel[device.status]}</span>
                        </td>
                        <td className="px-3 py-2.5 text-[13px] text-muted">{device.assignedUserName}</td>
                        <td className="px-3 py-2.5 text-right text-[13px] text-muted">{lastActiveLabel(device)}</td>
                        <td className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => setEditingDevice(device)}
                            aria-label={`Ubah perangkat ${device.name}`}
                            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                          >
                            <Pencil className="size-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line md:hidden">
              {sorted.map((device) => {
                const Icon = typeIcons[device.type];
                return (
                  <li key={device.id} className="flex min-h-[44px] items-start gap-3 px-4 py-3">
                    <span
                      className={[
                        "grid size-10 shrink-0 place-items-center rounded-[6px]",
                        device.isCurrentDevice ? "bg-brand text-on-brand" : "border border-line text-muted",
                      ].join(" ")}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <p className="truncate text-[15px] font-semibold">{device.name}</p>
                        {device.isCurrentDevice && (
                          <span className="rounded-[4px] bg-brand-soft px-1.5 py-0.5 text-[12px] font-semibold text-brand">Perangkat ini</span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[13px] text-muted">{deviceMeta(device)}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-muted">
                        <UserRound className="size-3.5 shrink-0" aria-hidden />
                        {device.assignedUserName}
                        <span className="size-1 rounded-full bg-line" aria-hidden />
                        {lastActiveLabel(device)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className={`text-[13px] font-semibold ${statusTextClass[device.status]}`}>{statusLabel[device.status]}</span>
                      <button
                        type="button"
                        onClick={() => setEditingDevice(device)}
                        aria-label={`Ubah perangkat ${device.name}`}
                        className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                      >
                        <Pencil className="size-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>{formatNumber(devices.length)} perangkat terdaftar</span>
          <span>Perubahan tersimpan di perangkat</span>
        </div>
      </section>

      {editingDevice && (
        <DeviceFormModal
          device={editingDevice}
          users={users}
          onSubmit={handleSaveDevice}
          onClose={() => setEditingDevice(null)}
        />
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}

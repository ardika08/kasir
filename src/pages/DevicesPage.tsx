import { useEffect, useMemo, useState } from "react";
import {
  Clock3,
  Info,
  Monitor,
  MonitorSmartphone,
  Pencil,
  Printer,
  Smartphone,
  Tablet,
  UserRound,
  Wifi,
  WifiOff,
} from "lucide-react";
import DeviceFormModal from "../components/devices/DeviceFormModal";
import Toast from "../components/ui/Toast";
import {
  deviceTypeLabels,
  type DeviceStatus,
  type DeviceType,
  type StoreDevice,
} from "../data/devices";
import { useDevices } from "../hooks/useDevices";
import { useUsers } from "../hooks/useUsers";
import { formatDateTime, formatNumber } from "../lib/format";

const typeIcons: Record<DeviceType, typeof Monitor> = {
  desktop: Monitor,
  tablet: Tablet,
  phone: Smartphone,
  printer: Printer,
};

const statusStyles: Record<
  DeviceStatus,
  { label: string; className: string; dotClass: string }
> = {
  active: {
    label: "Online",
    className: "bg-success-soft text-success",
    dotClass: "bg-success",
  },
  idle: {
    label: "Siaga",
    className: "bg-warning-soft text-warning",
    dotClass: "bg-warning",
  },
  offline: {
    label: "Offline",
    className: "bg-surface-muted text-muted",
    dotClass: "bg-muted",
  },
};

const statusOrder: Record<DeviceStatus, number> = {
  active: 0,
  idle: 1,
  offline: 2,
};

function lastActiveLabel(device: StoreDevice): string {
  if (device.status === "offline") {
    return device.lastActiveAt
      ? `Terakhir aktif ${formatDateTime(device.lastActiveAt)}`
      : "Belum pernah aktif";
  }

  if (device.status === "idle") {
    return device.lastActiveAt
      ? `Terakhir aktif ${formatDateTime(device.lastActiveAt)}`
      : "Belum pernah aktif";
  }

  return "Aktif sekarang";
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
          ? {
              ...device,
              name: values.name,
              assignedUserName: values.assignedUserName,
            }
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
    {
      key: "total",
      label: "Total Perangkat",
      value: formatNumber(devices.length),
      helper: "terhubung ke toko",
      icon: MonitorSmartphone,
      iconClass: "bg-brand-soft text-brand",
    },
    {
      key: "online",
      label: "Online",
      value: formatNumber(online),
      helper: "sedang dipakai",
      icon: Wifi,
      iconClass: "bg-success-soft text-success",
    },
    {
      key: "idle",
      label: "Siaga",
      value: formatNumber(idle),
      helper: "menunggu sesi",
      icon: Clock3,
      iconClass: "bg-warning-soft text-warning",
    },
    {
      key: "offline",
      label: "Offline",
      value: formatNumber(offline),
      helper: "tidak terhubung",
      icon: WifiOff,
      iconClass: "bg-surface-muted text-muted",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
          Perangkat Kasir
        </h1>
        <p className="mt-0.5 text-[12px] text-muted md:text-[13px]">
          Pantau perangkat yang memakai akun toko dan kapan terakhir aktif.
        </p>
      </div>

      <section
        aria-label="Ringkasan perangkat"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:gap-3"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.key}
              className="rounded-2xl border border-line bg-surface p-3 card-shadow sm:p-3.5 lg:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="pt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-muted sm:text-[10px] lg:text-[10.5px]">
                  {stat.label}
                </p>
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-md sm:size-8 sm:rounded-lg lg:size-9 ${stat.iconClass}`}
                >
                  <Icon className="size-3 sm:size-4" />
                </span>
              </div>
              <p className="mt-1.5 text-[18px] font-semibold leading-none tracking-tight tabular sm:text-[22px] lg:text-[26px]">
                {stat.value}
              </p>
              <p className="mt-1 truncate text-[9.5px] text-muted sm:text-[10.5px]">
                {stat.helper}
              </p>
            </div>
          );
        })}
      </section>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
        <Info className="mt-0.5 size-4 shrink-0 text-brand" />
        <p className="text-[11px] leading-relaxed text-muted">
          Setiap perangkat memiliki sesi sendiri. Data transaksi tetap tersimpan lokal
          dan disinkronkan otomatis saat online.
        </p>
      </div>

      <section
        aria-label="Daftar perangkat"
        className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
          <div>
            <h2 className="text-[13.5px] font-semibold">Daftar Perangkat</h2>
            <p className="text-[11px] text-muted">
              {formatNumber(devices.length)} perangkat terdaftar
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-success-soft px-2 py-1 text-[10px] font-semibold text-success">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            {online} online
          </span>
        </div>

        <ul className="divide-y divide-line">
          {sorted.map((device) => {
            const Icon = typeIcons[device.type];
            const status = statusStyles[device.status];

            return (
              <li key={device.id} className="flex items-start gap-3 px-4 py-3.5">
                <span
                  className={[
                    "grid size-10 shrink-0 place-items-center rounded-lg",
                    device.isCurrentDevice
                      ? "bg-brand text-on-brand"
                      : "bg-brand-soft text-brand",
                  ].join(" ")}
                >
                  <Icon className="size-5" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <p className="truncate text-[12.5px] font-semibold">{device.name}</p>
                    {device.isCurrentDevice && (
                      <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[9px] font-semibold text-brand">
                        Perangkat ini
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[10.5px] text-muted">
                    {deviceTypeLabels[device.type]} · {device.os} · {device.browser}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-muted">
                    <UserRound className="size-3 shrink-0" />
                    {device.assignedUserName}
                    <span className="mx-0.5 text-line">·</span>
                    {lastActiveLabel(device)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold ${status.className}`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${status.dotClass}`}
                      aria-hidden="true"
                    />
                    {status.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingDevice(device)}
                    aria-label={`Ubah perangkat ${device.name}`}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2 text-[10px] font-medium text-muted transition-colors hover:border-brand/30 hover:text-brand"
                  >
                    <Pencil className="size-3" />
                    Ubah
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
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

import { useEffect, useMemo, useState } from "react";
import {
  Clock3,
  Info,
  Monitor,
  MonitorSmartphone,
  Pencil,
  Power,
  PowerOff,
  Printer,
  RotateCw,
  Smartphone,
  Tablet,
  Trash2,
  UserRound,
  Wifi,
  WifiOff,
} from "lucide-react";
import DeviceFormModal from "../components/devices/DeviceFormModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast from "../components/ui/Toast";
import { deviceTypeLabels, type DeviceStatus, type DeviceType, type StoreDevice } from "../data/devices";
import { useDevices } from "../hooks/useDevices";
import { useUsers } from "../hooks/useUsers";
import { describeDeviceError } from "../lib/devices-api";
import { formatDateTime, formatNumber } from "../lib/format";

const typeIcons: Record<DeviceType, typeof Monitor> = {
  desktop: Monitor,
  tablet: Tablet,
  phone: Smartphone,
  printer: Printer,
};

const statusTextClass: Record<DeviceStatus, string> = {
  active: "text-success",
  inactive: "text-danger",
};

const statusLabel: Record<DeviceStatus, string> = {
  active: "Aktif",
  inactive: "Nonaktif",
};

const statusOrder: Record<DeviceStatus, number> = { active: 0, inactive: 1 };

type ConfirmAction = {
  kind: "deactivate" | "activate" | "delete";
  device: StoreDevice;
};

const ONLINE_WINDOW_MS = 2 * 60 * 1000;

function isOnlineNow(device: StoreDevice): boolean {
  if (device.status !== "active" || !device.lastActiveAt) return false;
  const time = Date.parse(device.lastActiveAt);
  return Number.isFinite(time) && Date.now() - time <= ONLINE_WINDOW_MS;
}

function lastActiveLabel(device: StoreDevice): string {
  return device.lastActiveAt
    ? `Terakhir aktif ${formatDateTime(device.lastActiveAt)}`
    : "Belum pernah aktif";
}

function deviceMeta(device: StoreDevice): string {
  const parts = [deviceTypeLabels[device.type], device.os, device.browser].filter(
    (part) => part.trim() !== "",
  );
  return parts.length > 0 ? parts.join(" · ") : "Informasi perangkat tidak tersedia";
}

function confirmCopy(action: ConfirmAction) {
  if (action.kind === "deactivate") {
    return {
      title: "Nonaktifkan perangkat?",
      message: `Nonaktifkan perangkat "${action.device.name}"? Perangkat ini tidak bisa membuat transaksi baru sampai diaktifkan kembali. Antrean dan data lokalnya tetap tersimpan dan tidak ditandai gagal.`,
      confirmLabel: "Nonaktifkan",
      variant: "danger" as const,
    };
  }
  if (action.kind === "activate") {
    return {
      title: "Aktifkan kembali perangkat?",
      message: `Aktifkan kembali perangkat "${action.device.name}"? Pengguna perlu masuk ulang di perangkat itu agar bisa bertransaksi dan mengirim antrean.`,
      confirmLabel: "Aktifkan",
      variant: "default" as const,
    };
  }
  return {
    title: "Hapus perangkat?",
    message: `Hapus perangkat "${action.device.name}" dari daftar toko? Perangkat yang masih punya sesi aktif harus dinonaktifkan terlebih dahulu.`,
    confirmLabel: "Hapus",
    variant: "danger" as const,
  };
}

type DeviceActionsProps = {
  device: StoreDevice;
  onEdit: (device: StoreDevice) => void;
  onAction: (action: ConfirmAction) => void;
};

function DeviceActions({ device, onEdit, onAction }: DeviceActionsProps) {
  const current = device.isCurrentDevice;

  return (
    <div className="flex items-center justify-end gap-0.5">
      <button
        type="button"
        onClick={() => onEdit(device)}
        aria-label={`Ubah perangkat ${device.name}`}
        title="Ubah nama dan pengguna"
        className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
      >
        <Pencil className="size-4" />
      </button>

      {device.status === "active" ? (
        <button
          type="button"
          onClick={() => onAction({ kind: "deactivate", device })}
          disabled={current}
          aria-label={`Nonaktifkan perangkat ${device.name}`}
          title={
            current
              ? "Perangkat ini sedang Anda pakai dan tidak dapat dinonaktifkan."
              : "Nonaktifkan perangkat"
          }
          className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
        >
          <PowerOff className="size-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onAction({ kind: "activate", device })}
          aria-label={`Aktifkan perangkat ${device.name}`}
          title="Aktifkan kembali perangkat"
          className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-success"
        >
          <Power className="size-4" />
        </button>
      )}

      <button
        type="button"
        onClick={() => onAction({ kind: "delete", device })}
        disabled={current}
        aria-label={`Hapus perangkat ${device.name}`}
        title={
          current
            ? "Perangkat ini sedang Anda pakai dan tidak dapat dihapus."
            : "Hapus perangkat tak terpakai"
        }
        className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

export default function DevicesPage() {
  const {
    devices,
    loading,
    error,
    reload,
    saveDevice,
    deactivateDevice,
    activateDevice,
    deleteDevice,
  } = useDevices();
  const { users } = useUsers();
  const [editingDevice, setEditingDevice] = useState<StoreDevice | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<"success" | "warning" | "neutral" | "error">("success");

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (message: string, tone: "success" | "error" = "success") => {
    setToastTone(tone);
    setToast(message);
  };

  const handleSaveDevice = async (values: { name: string; userId: string | null }) => {
    if (!editingDevice) return;
    await saveDevice(editingDevice.id, {
      name: values.name,
      user_id: values.userId === null ? null : Number(values.userId),
    });
    setEditingDevice(null);
    notify("Perangkat berhasil diperbarui.");
  };

  const handleConfirmAction = async () => {
    const action = confirmAction;
    if (!action) return;
    setConfirmAction(null);

    try {
      if (action.kind === "deactivate") {
        await deactivateDevice(action.device.id);
        notify(`Perangkat ${action.device.name} dinonaktifkan.`);
      } else if (action.kind === "activate") {
        await activateDevice(action.device.id);
        notify(`Perangkat ${action.device.name} diaktifkan kembali.`);
      } else {
        await deleteDevice(action.device.id);
        notify(`Perangkat ${action.device.name} dihapus.`);
      }
    } catch (actionError) {
      notify(describeDeviceError(actionError), "error");
    }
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

  const activeCount = devices.filter((device) => device.status === "active").length;
  const inactiveCount = devices.filter((device) => device.status === "inactive").length;
  const onlineCount = devices.filter(isOnlineNow).length;

  const stats = [
    {
      key: "total",
      label: "Total Perangkat",
      value: formatNumber(devices.length),
      helper: "terdaftar di toko",
      icon: MonitorSmartphone,
    },
    {
      key: "active",
      label: "Aktif",
      value: formatNumber(activeCount),
      helper: "diizinkan bertransaksi",
      icon: Wifi,
    },
    {
      key: "inactive",
      label: "Nonaktif",
      value: formatNumber(inactiveCount),
      helper: "diblokir sementara",
      icon: WifiOff,
    },
    {
      key: "online",
      label: "Online",
      value: formatNumber(onlineCount),
      helper: "aktif dalam 2 menit",
      icon: Clock3,
    },
  ];

  const copy = confirmAction ? confirmCopy(confirmAction) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Perangkat Kasir</h1>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">
            Pantau perangkat yang memakai akun toko, pengguna aktifnya, dan kapan terakhir
            aktif.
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
          Setiap perangkat memiliki sesi sendiri. Data transaksi tetap tersimpan lokal dan
          disinkronkan otomatis saat online. Perangkat nonaktif tidak bisa membuat transaksi
          baru sampai diaktifkan kembali.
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
          <span className="text-[13px] font-medium text-muted">{activeCount} aktif</span>
        </div>

        {error && devices.length > 0 && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-danger-soft px-4 py-2.5 text-[13px] font-medium text-danger"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void reload()}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-danger/40 px-3 text-[13px] font-semibold transition-colors hover:bg-surface"
            >
              <RotateCw className="size-4" aria-hidden />
              Muat ulang
            </button>
          </div>
        )}

        {loading && devices.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <MonitorSmartphone className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">Memuat perangkat...</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Mengambil daftar perangkat dari server toko.
            </p>
          </div>
        ) : error && devices.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <MonitorSmartphone className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">Gagal memuat perangkat</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void reload()}
              className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <RotateCw className="size-4" aria-hidden />
              Coba lagi
            </button>
          </div>
        ) : sorted.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <MonitorSmartphone className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">Belum ada perangkat</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Perangkat yang memakai akun toko akan muncul di sini setelah pengguna masuk.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-line text-[13px] font-semibold text-muted">
                    <th className="px-4 py-2.5 font-semibold">Perangkat</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">Pengguna aktif</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Terakhir aktif</th>
                    <th className="w-36 px-3 py-2.5 text-right font-semibold">Aksi</th>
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
                        <td className="px-3 py-2.5">
                          <DeviceActions
                            device={device}
                            onEdit={setEditingDevice}
                            onAction={setConfirmAction}
                          />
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
                  <li key={device.id} className="px-4 py-3">
                    <div className="flex items-start gap-3">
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
                        </p>
                        <p className="mt-0.5 truncate text-[13px] text-muted">{lastActiveLabel(device)}</p>
                      </div>
                      <span className={`shrink-0 text-[13px] font-semibold ${statusTextClass[device.status]}`}>{statusLabel[device.status]}</span>
                    </div>
                    <div className="mt-2 border-t border-line pt-1">
                      <DeviceActions
                        device={device}
                        onEdit={setEditingDevice}
                        onAction={setConfirmAction}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>{formatNumber(devices.length)} perangkat terdaftar</span>
          <span>Perubahan tersimpan di server</span>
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

      {confirmAction && copy && (
        <ConfirmDialog
          title={copy.title}
          message={copy.message}
          choices={[
            {
              label: copy.confirmLabel,
              onClick: () => {
                void handleConfirmAction();
              },
              variant: copy.variant,
            },
          ]}
          onClose={() => setConfirmAction(null)}
        />
      )}

      {toast && <Toast message={toast} tone={toastTone} />}
    </div>
  );
}

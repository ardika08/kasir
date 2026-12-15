import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { MonitorSmartphone, Save, X } from "lucide-react";
import {
  deviceTypeLabels,
  type StoreDevice,
} from "../../data/devices";
import type { StoreUser } from "../../data/users";

type DeviceFormModalProps = {
  device: StoreDevice;
  users: StoreUser[];
  onSubmit: (values: { name: string; assignedUserName: string }) => void;
  onClose: () => void;
};

type FormErrors = Partial<Record<"name" | "assignedUserName", string>>;

export default function DeviceFormModal({
  device,
  users,
  onSubmit,
  onClose,
}: DeviceFormModalProps) {
  const [name, setName] = useState(device.name);
  const [assignedUserName, setAssignedUserName] = useState(device.assignedUserName);
  const [errors, setErrors] = useState<FormErrors>({});
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameRef.current?.focus();
    nameRef.current?.select();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const assignableUsers = users.filter(
    (user) =>
      user.status !== "inactive" || user.name === device.assignedUserName,
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const nextErrors: FormErrors = {};

    if (name.trim() === "") {
      nextErrors.name = "Nama perangkat wajib diisi.";
    }

    if (assignedUserName.trim() === "") {
      nextErrors.assignedUserName = "Pilih pengguna untuk perangkat ini.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSubmit({ name: name.trim(), assignedUserName });
  };

  const dialogRef = useFocusTrap<HTMLDivElement>();

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="device-form-title"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <MonitorSmartphone className="size-5" />
            </span>
            <div>
              <h2 id="device-form-title" className="text-[14px] font-semibold">
                Ubah Perangkat
              </h2>
              <p className="text-[11px] text-muted">
                {deviceTypeLabels[device.type]} · {device.os} · {device.browser}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form perangkat"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-3 px-4 py-4">
            <div>
              <label
                htmlFor="device-name"
                className="text-[11px] font-semibold text-muted"
              >
                Nama perangkat
              </label>
              <input
                id="device-name"
                ref={nameRef}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) {
                    setErrors((current) => ({ ...current, name: undefined }));
                  }
                }}
                maxLength={40}
                placeholder="Contoh: Tablet Kasir Depan"
                className={[
                  "mt-1 h-10 w-full rounded-lg border bg-surface-muted px-3 text-[12.5px] outline-none transition-colors focus:bg-surface focus:ring-2",
                  errors.name
                    ? "border-danger focus:border-danger focus:ring-danger/10"
                    : "border-line focus:border-brand focus:ring-brand/10",
                ].join(" ")}
              />
              {errors.name && (
                <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="device-user"
                className="text-[11px] font-semibold text-muted"
              >
                Ditugaskan ke
              </label>
              <select
                id="device-user"
                value={assignedUserName}
                onChange={(event) => {
                  setAssignedUserName(event.target.value);
                  if (errors.assignedUserName) {
                    setErrors((current) => ({
                      ...current,
                      assignedUserName: undefined,
                    }));
                  }
                }}
                className={[
                  "mt-1 h-10 w-full rounded-lg border bg-surface-muted px-3 text-[12.5px] outline-none transition-colors focus:bg-surface focus:ring-2",
                  errors.assignedUserName
                    ? "border-danger focus:border-danger focus:ring-danger/10"
                    : "border-line focus:border-brand focus:ring-brand/10",
                ].join(" ")}
              >
                <option value="">Pilih pengguna…</option>
                {assignableUsers.map((user) => (
                  <option key={user.id} value={user.name}>
                    {user.name}
                    {user.status === "invited" ? " (diundang)" : ""}
                  </option>
                ))}
              </select>
              {errors.assignedUserName && (
                <p className="mt-1 text-[10.5px] font-medium text-danger">
                  {errors.assignedUserName}
                </p>
              )}
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                Perangkat akan memakai sesi pengguna ini saat dipakai di toko.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-line px-3.5 text-[11.5px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              Batal
            </button>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[11.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
            >
              <Save className="size-3.5" />
              Simpan Perubahan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

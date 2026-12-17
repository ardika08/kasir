import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Save, X } from "lucide-react";
import { deviceTypeLabels, type StoreDevice } from "../../data/devices";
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
    (user) => user.status !== "inactive" || user.name === device.assignedUserName,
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

  const inputClass = (hasError: boolean) =>
    [
      "mt-1.5 h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus-visible:outline-none",
      hasError ? "border-danger focus:border-danger" : "border-line focus:border-brand",
    ].join(" ");

  const labelClass = "text-[13px] font-semibold";
  const fieldError = (message?: string) =>
    message ? <p className="mt-1.5 text-[13px] font-medium text-danger">{message}</p> : null;

  const dialogRef = useFocusTrap<HTMLFormElement>();

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="device-form-title"
        onSubmit={handleSubmit}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="device-form-title" className="text-[18px] font-bold leading-tight">
              Ubah Perangkat
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {deviceTypeLabels[device.type]} · {device.os} · {device.browser}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form perangkat"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-5">
          <div className="space-y-4">
            <div>
              <label htmlFor="device-name" className={labelClass}>
                Nama perangkat
              </label>
              <input
                id="device-name"
                ref={nameRef}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                }}
                maxLength={40}
                placeholder="Contoh: Tablet Kasir Depan"
                className={inputClass(Boolean(errors.name))}
              />
              {fieldError(errors.name)}
            </div>

            <div>
              <label htmlFor="device-user" className={labelClass}>
                Ditugaskan ke
              </label>
              <select
                id="device-user"
                value={assignedUserName}
                onChange={(event) => {
                  setAssignedUserName(event.target.value);
                  if (errors.assignedUserName) {
                    setErrors((current) => ({ ...current, assignedUserName: undefined }));
                  }
                }}
                className={inputClass(Boolean(errors.assignedUserName))}
              >
                <option value="">Pilih pengguna…</option>
                {assignableUsers.map((user) => (
                  <option key={user.id} value={user.name}>
                    {user.name}
                    {user.status === "invited" ? " (diundang)" : ""}
                  </option>
                ))}
              </select>
              {fieldError(errors.assignedUserName)}
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                Perangkat akan memakai sesi pengguna ini saat dipakai di toko.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-[6px] border border-line px-4 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            Batal
          </button>
          <button
            type="submit"
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <Save className="size-4" strokeWidth={2.2} />
            Simpan Perubahan
          </button>
        </div>
      </form>
    </div>
  );
}

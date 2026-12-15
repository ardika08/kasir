import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, Mail, UserPlus, X } from "lucide-react";
import type { UserRole } from "../../data/users";
import { roleOptions } from "../../data/users";

export type NewUserValues = {
  name: string;
  email: string;
  phone: string;
  role: Exclude<UserRole, "owner">;
};

type UserFormModalProps = {
  existingEmails: string[];
  onSubmit: (values: NewUserValues) => void;
  onClose: () => void;
};

type FormErrors = Partial<Record<"name" | "email" | "phone", string>>;

const assignableRoles = roleOptions.filter(
  (option) => option.value !== "owner",
) as {
  value: NewUserValues["role"];
  label: string;
  description: string;
}[];

export default function UserFormModal({
  existingEmails,
  onSubmit,
  onClose,
}: UserFormModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<NewUserValues["role"]>("cashier");
  const [errors, setErrors] = useState<FormErrors>({});
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const nextErrors: FormErrors = {};
    const trimmedEmail = email.trim().toLowerCase();
    const digits = phone.replace(/\D/g, "");

    if (name.trim() === "") {
      nextErrors.name = "Nama pengguna wajib diisi.";
    }

    if (trimmedEmail === "") {
      nextErrors.email = "Email pengguna wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    } else if (existingEmails.includes(trimmedEmail)) {
      nextErrors.email = "Email sudah dipakai pengguna lain.";
    }

    if (digits === "") {
      nextErrors.phone = "Nomor WhatsApp wajib diisi.";
    } else if (digits.length < 9 || digits.length > 15) {
      nextErrors.phone = "Nomor WhatsApp tidak valid.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSubmit({
      name: name.trim(),
      email: trimmedEmail,
      phone: phone.trim(),
      role,
    });
  };

  const inputClass = (hasError: boolean) =>
    [
      "mt-1 h-10 w-full rounded-lg border bg-surface-muted px-3 text-[12.5px] outline-none transition-colors focus:bg-surface focus:ring-2",
      hasError
        ? "border-danger focus:border-danger focus:ring-danger/10"
        : "border-line focus:border-brand focus:ring-brand/10",
    ].join(" ");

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
        aria-labelledby="user-form-title"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <UserPlus className="size-5" />
            </span>
            <div>
              <h2 id="user-form-title" className="text-[14px] font-semibold">
                Tambah Pengguna Baru
              </h2>
              <p className="text-[11px] text-muted">
                Undang staf dan tentukan perannya di toko.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form pengguna"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-3 px-4 py-4">
            <div>
              <label htmlFor="user-name" className="text-[11px] font-semibold text-muted">
                Nama lengkap
              </label>
              <input
                id="user-name"
                ref={nameRef}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) {
                    setErrors((current) => ({ ...current, name: undefined }));
                  }
                }}
                maxLength={80}
                placeholder="Contoh: Siti Rahma"
                className={inputClass(Boolean(errors.name))}
              />
              {errors.name && (
                <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.name}</p>
              )}
            </div>

            <div>
              <label htmlFor="user-email" className="text-[11px] font-semibold text-muted">
                Email
              </label>
              <input
                id="user-email"
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (errors.email) {
                    setErrors((current) => ({ ...current, email: undefined }));
                  }
                }}
                maxLength={120}
                placeholder="nama@tokoku.id"
                className={inputClass(Boolean(errors.email))}
              />
              {errors.email && (
                <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="user-phone" className="text-[11px] font-semibold text-muted">
                Nomor WhatsApp
              </label>
              <input
                id="user-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (errors.phone) {
                    setErrors((current) => ({ ...current, phone: undefined }));
                  }
                }}
                maxLength={20}
                placeholder="Contoh: 0812-3456-7890"
                className={inputClass(Boolean(errors.phone))}
              />
              {errors.phone && (
                <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.phone}</p>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold text-muted">Peran & akses</p>
              <div className="mt-1.5 space-y-1.5">
                {assignableRoles.map((option) => {
                  const selected = role === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setRole(option.value)}
                      className={[
                        "flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors",
                        selected
                          ? "border-brand bg-brand-soft/60"
                          : "border-line bg-surface hover:border-brand/30",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "mt-0.5 grid size-6 shrink-0 place-items-center rounded-md",
                          selected
                            ? "bg-brand text-white"
                            : "bg-surface-muted text-muted",
                        ].join(" ")}
                      >
                        {selected ? (
                          <Check className="size-3.5" strokeWidth={3} />
                        ) : (
                          <Mail className="size-3.5" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[12px] font-semibold">{option.label}</span>
                        <span className="block text-[10.5px] leading-relaxed text-muted">
                          {option.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="rounded-lg bg-surface-muted px-3 py-2 text-[10.5px] leading-relaxed text-muted">
              Pengguna baru masuk daftar dengan status <strong>Diundang</strong> sampai
              akunnya diaktifkan.
            </p>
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
              <UserPlus className="size-3.5" />
              Tambah & Undang
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

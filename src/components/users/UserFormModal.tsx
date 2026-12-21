import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, Eye, EyeOff, UserPlus, X } from "lucide-react";
import type { UserRole } from "../../data/users";
import { roleOptions } from "../../data/users";
import { describeUserError } from "../../lib/users-api";

export type NewUserValues = {
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  password: string;
};

type UserFormModalProps = {
  existingEmails: string[];
  onSubmit: (values: NewUserValues) => Promise<void>;
  onClose: () => void;
};

type FormErrors = Partial<Record<"name" | "email" | "phone" | "password", string>>;

export default function UserFormModal({
  existingEmails,
  onSubmit,
  onClose,
}: UserFormModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>("cashier");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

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

    if (password.length < 8) {
      nextErrors.password = "Kata sandi awal minimal 8 karakter.";
    }

    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        email: trimmedEmail,
        phone: phone.trim(),
        role,
        password,
      });
    } catch (error) {
      setFormError(describeUserError(error));
    } finally {
      setSubmitting(false);
    }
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
        aria-labelledby="user-form-title"
        onSubmit={handleSubmit}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="user-form-title" className="text-[18px] font-bold leading-tight">
              Tambah Pengguna Baru
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Tentukan peran dan kata sandi awal untuk staf toko.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form pengguna"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-5">
          <div className="space-y-4">
            {formError && (
              <p
                role="alert"
                className="rounded-[6px] border border-danger/45 bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger"
              >
                {formError}
              </p>
            )}
            <div>
              <label htmlFor="user-name" className={labelClass}>
                Nama lengkap
              </label>
              <input
                id="user-name"
                ref={nameRef}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                }}
                maxLength={80}
                placeholder="Contoh: Siti Rahma"
                className={inputClass(Boolean(errors.name))}
              />
              {fieldError(errors.name)}
            </div>

            <div>
              <label htmlFor="user-email" className={labelClass}>
                Email
              </label>
              <input
                id="user-email"
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
                }}
                maxLength={120}
                placeholder="nama@tokoku.id"
                className={inputClass(Boolean(errors.email))}
              />
              {fieldError(errors.email)}
            </div>

            <div>
              <label htmlFor="user-phone" className={labelClass}>
                Nomor WhatsApp
              </label>
              <input
                id="user-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (errors.phone) setErrors((current) => ({ ...current, phone: undefined }));
                }}
                maxLength={20}
                placeholder="Contoh: 0812-3456-7890"
                className={inputClass(Boolean(errors.phone))}
              />
              {fieldError(errors.phone)}
            </div>

            <div>
              <label htmlFor="user-password" className={labelClass}>
                Kata sandi awal
              </label>
              <div className="relative">
                <input
                  id="user-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (errors.password) {
                      setErrors((current) => ({ ...current, password: undefined }));
                    }
                  }}
                  minLength={8}
                  maxLength={255}
                  placeholder="Minimal 8 karakter"
                  aria-describedby="user-password-help"
                  className={`${inputClass(Boolean(errors.password))} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  aria-pressed={showPassword}
                  className="absolute right-0.5 top-1/2 mt-0.5 grid size-11 -translate-y-1/2 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <p id="user-password-help" className="mt-1.5 text-[13px] leading-relaxed text-muted">
                Berikan kata sandi awal ini kepada pengguna. Statusnya menjadi menunggu
                masuk pertama sampai ia masuk.
              </p>
              {fieldError(errors.password)}
            </div>

            <div>
              <p id="user-role-label" className={labelClass}>
                Peran &amp; akses
              </p>
              <div className="mt-1.5 space-y-1.5">
                {roleOptions.map((option) => {
                  const selected = role === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setRole(option.value)}
                      className={[
                        "flex w-full items-start gap-2.5 rounded-[6px] border p-3 text-left transition-colors",
                        selected ? "border-brand bg-brand-soft/60" : "border-line bg-surface hover:border-brand/30",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-[4px]",
                          selected ? "bg-brand text-on-brand" : "border border-line text-muted",
                        ].join(" ")}
                      >
                        {selected && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-semibold">{option.label}</span>
                        <span className="block text-[13px] leading-relaxed text-muted">
                          {option.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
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
            disabled={submitting}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-wait disabled:opacity-70"
          >
            <UserPlus className="size-4" strokeWidth={2.2} />
            {submitting ? "Menyimpan..." : "Tambah Pengguna"}
          </button>
        </div>
      </form>
    </div>
  );
}

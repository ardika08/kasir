import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Eye, EyeOff, KeyRound, Save, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import type { StoreUser, UserRole } from "../../data/users";
import { roleOptions } from "../../data/users";
import { describeUserError } from "../../lib/users-api";

const inputClass = (hasError: boolean) =>
  [
    "mt-1.5 h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus-visible:outline-none",
    hasError ? "border-danger focus:border-danger" : "border-line focus:border-brand",
  ].join(" ");

function useModalLifecycle(onClose: () => void) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);
}

type EditUserModalProps = {
  user: StoreUser;
  onSubmit: (values: { name: string; phone: string; role: UserRole }) => Promise<void>;
  onClose: () => void;
};

export function EditUserModal({ user, onSubmit, onClose }: EditUserModalProps) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [role, setRole] = useState<UserRole>(user.role);
  const [errors, setErrors] = useState<Partial<Record<"name" | "phone", string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useFocusTrap<HTMLFormElement>();
  const nameRef = useRef<HTMLInputElement>(null);
  useModalLifecycle(onClose);

  useEffect(() => {
    window.setTimeout(() => nameRef.current?.focus(), 0);
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: Partial<Record<"name" | "phone", string>> = {};
    const digits = phone.replace(/\D/g, "");
    if (name.trim() === "") {
      nextErrors.name = "Nama pengguna wajib diisi.";
    }
    if (phone.trim() !== "" && (digits.length < 9 || digits.length > 15)) {
      nextErrors.phone = "Nomor WhatsApp tidak valid.";
    }
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), phone: phone.trim(), role });
    } catch (error) {
      setFormError(describeUserError(error));
    } finally {
      setSubmitting(false);
    }
  };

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
        aria-labelledby="edit-user-title"
        onSubmit={handleSubmit}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="edit-user-title" className="text-[18px] font-bold leading-tight">
              Ubah Pengguna
            </h2>
            <p className="mt-0.5 truncate text-[13px] text-muted">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form ubah pengguna"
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
              <label htmlFor="edit-user-name" className="text-[13px] font-semibold">
                Nama lengkap
              </label>
              <input
                id="edit-user-name"
                ref={nameRef}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                }}
                maxLength={100}
                className={inputClass(Boolean(errors.name))}
              />
              {errors.name && (
                <p className="mt-1.5 text-[13px] font-medium text-danger">{errors.name}</p>
              )}
            </div>

            <div>
              <label htmlFor="edit-user-phone" className="text-[13px] font-semibold">
                Nomor WhatsApp
              </label>
              <input
                id="edit-user-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (errors.phone) setErrors((current) => ({ ...current, phone: undefined }));
                }}
                maxLength={30}
                placeholder="Contoh: 0812-3456-7890"
                className={inputClass(Boolean(errors.phone))}
              />
              {errors.phone && (
                <p className="mt-1.5 text-[13px] font-medium text-danger">{errors.phone}</p>
              )}
            </div>

            <div>
              <p className="text-[13px] font-semibold">Peran &amp; akses</p>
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
            <Save className="size-4" aria-hidden />
            {submitting ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </div>
      </form>
    </div>
  );
}

type ResetPasswordModalProps = {
  user: StoreUser;
  onSubmit: (password: string) => Promise<void>;
  onClose: () => void;
};

export function ResetPasswordModal({ user, onSubmit, onClose }: ResetPasswordModalProps) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useFocusTrap<HTMLFormElement>();
  const inputRef = useRef<HTMLInputElement>(null);
  useModalLifecycle(onClose);

  useEffect(() => {
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    if (password.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }

    setError(null);
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmit(password);
    } catch (submitError) {
      setFormError(describeUserError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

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
        aria-labelledby="reset-password-title"
        onSubmit={handleSubmit}
        className="flex w-full max-w-md flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="reset-password-title" className="text-[18px] font-bold leading-tight">
              Atur Ulang Kata Sandi
            </h2>
            <p className="mt-0.5 truncate text-[13px] text-muted">{user.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form kata sandi"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="p-5">
          {formError && (
            <p
              role="alert"
              className="mb-3 rounded-[6px] border border-danger/45 bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger"
            >
              {formError}
            </p>
          )}
          <label htmlFor="reset-user-password" className="text-[13px] font-semibold">
            Kata sandi baru
          </label>
          <div className="relative">
            <input
              id="reset-user-password"
              ref={inputRef}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) setError(null);
              }}
              minLength={8}
              maxLength={255}
              placeholder="Minimal 8 karakter"
              aria-describedby="reset-password-help"
              className={`${inputClass(Boolean(error))} pr-12`}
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
          <p id="reset-password-help" className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Semua sesi pengguna ini akan keluar dan ia perlu masuk lagi dengan kata sandi baru.
          </p>
          {error && <p className="mt-1.5 text-[13px] font-medium text-danger">{error}</p>}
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
            <KeyRound className="size-4" aria-hidden />
            {submitting ? "Menyimpan..." : "Atur Ulang"}
          </button>
        </div>
      </form>
    </div>
  );
}

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, X } from "lucide-react";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { roleLabels } from "../../data/users";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { ApiError, changePasswordRequest } from "../../lib/api";
import { useOnlineStatus } from "../../lib/hooks";

type FieldName = "current" | "password" | "confirmation";
type FieldErrors = Partial<Record<FieldName, string>>;
type PasswordVisibility = Record<FieldName, boolean>;

type AccountDialogProps = {
  onClose: () => void;
};

function errorFromServer(error: ApiError): { fields: FieldErrors; form: string | null } {
  const fields: FieldErrors = {};
  if (error.errors.current_password?.[0]) fields.current = error.errors.current_password[0];
  if (error.errors.password?.[0]) fields.password = error.errors.password[0];
  if (error.errors.password_confirmation?.[0]) {
    fields.confirmation = error.errors.password_confirmation[0];
  }

  if (Object.keys(fields).length > 0) {
    return { fields, form: null };
  }
  return { fields, form: error.message };
}

function describeError(error: unknown): string {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Perangkat sedang offline. Sambungkan internet untuk mengganti kata sandi.";
  }

  if (error instanceof ApiError) {
    switch (error.kind) {
      case "offline":
        return "Perangkat sedang offline. Sambungkan internet untuk mengganti kata sandi.";
      case "rate_limited": {
        if (error.retryAfter !== null) {
          return `Terlalu banyak percobaan. Coba lagi dalam ${error.retryAfter} detik.`;
        }
        return error.message || "Terlalu banyak percobaan. Coba lagi beberapa saat lagi.";
      }
      case "unauthorized":
        return "Sesi berakhir. Silakan masuk lagi untuk mengganti kata sandi.";
      case "network":
        return "Server KasirPro tidak dapat dijangkau. Periksa koneksi lalu coba lagi.";
      case "timeout":
        return "Server terlalu lama merespons. Coba lagi beberapa saat lagi.";
      case "server":
        return "Server sedang bermasalah. Coba lagi beberapa saat lagi.";
      case "validation":
      case "forbidden":
      case "client":
      case "device_disabled":
        return error.message;
      default:
        return "Gagal mengganti kata sandi. Coba lagi.";
    }
  }

  return "Gagal mengganti kata sandi. Coba lagi.";
}

type PasswordFieldProps = {
  id: string;
  label: string;
  autoComplete: string;
  value: string;
  visible: boolean;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onToggleVisible: () => void;
};

function PasswordField({
  id,
  label,
  autoComplete,
  value,
  visible,
  error,
  disabled = false,
  autoFocus = false,
  inputRef,
  onChange,
  onToggleVisible,
}: PasswordFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="text-[14px] font-semibold">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          ref={inputRef}
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={[
            "h-12 w-full rounded-[6px] border-[1.5px] bg-surface pl-3 pr-12 text-[16px] text-foreground outline-none transition-colors focus:border-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted",
            error ? "border-danger" : "border-line",
          ].join(" ")}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? `Sembunyikan ${label.toLowerCase()}` : `Tampilkan ${label.toLowerCase()}`}
          aria-pressed={visible}
          title={visible ? "Sembunyikan" : "Tampilkan"}
          className="absolute right-0.5 top-0.5 grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {visible ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
        </button>
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-[13px] font-medium leading-snug text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export default function AccountDialog({ onClose }: AccountDialogProps) {
  const { currentUser, role } = useCurrentUser();
  const online = useOnlineStatus();
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const currentPasswordRef = useRef<HTMLInputElement>(null);

  const [values, setValues] = useState<Record<FieldName, string>>({
    current: "",
    password: "",
    confirmation: "",
  });
  const [visible, setVisible] = useState<PasswordVisibility>({
    current: false,
    password: false,
    confirmation: false,
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    window.setTimeout(() => currentPasswordRef.current?.focus(), 0);
  }, []);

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

  const updateValue = (field: FieldName, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(null);
    if (success) setSuccess(null);
  };

  const toggleVisible = (field: FieldName) => {
    setVisible((current) => ({ ...current, [field]: !current[field] }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    if (!online) {
      setFormError("Perangkat sedang offline. Sambungkan internet untuk mengganti kata sandi.");
      return;
    }

    const nextErrors: FieldErrors = {};
    if (values.current === "") {
      nextErrors.current = "Kata sandi saat ini wajib diisi.";
    }
    if (values.password === "") {
      nextErrors.password = "Kata sandi baru wajib diisi.";
    } else if (values.password.length < 8) {
      nextErrors.password = "Kata sandi baru minimal 8 karakter.";
    } else if (values.current !== "" && values.password === values.current) {
      nextErrors.password = "Kata sandi baru tidak boleh sama dengan kata sandi saat ini.";
    }
    if (values.confirmation === "") {
      nextErrors.confirmation = "Konfirmasi kata sandi baru wajib diisi.";
    } else if (values.confirmation !== values.password) {
      nextErrors.confirmation = "Konfirmasi kata sandi baru tidak cocok.";
    }

    setFieldErrors(nextErrors);
    setFormError(null);
    setSuccess(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const response = await changePasswordRequest(values.current, values.password, values.confirmation);
      setValues({ current: "", password: "", confirmation: "" });
      setVisible({ current: false, password: false, confirmation: false });
      setFieldErrors({});
      setSuccess(response.message || "Kata sandi berhasil diperbarui.");
    } catch (error) {
      if (error instanceof ApiError && error.kind === "validation") {
        const mapped = errorFromServer(error);
        setFieldErrors(mapped.fields);
        setFormError(mapped.form);
      } else {
        setFormError(describeError(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = submitting || !online;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-dialog-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-start">
            <div className="min-w-0">
              <h2 id="account-dialog-title" className="text-[18px] font-bold leading-tight">
                Akun saya
              </h2>
              <p className="mt-1 text-[13px] leading-snug text-muted">
                {currentUser.name} · {roleLabels[role]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup Akun saya"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          <div className="rounded-[6px] border border-line bg-surface-muted px-3 py-2.5 text-[13px] leading-relaxed">
            <p className="font-semibold text-foreground">{currentUser.email}</p>
            <p className="mt-0.5 text-muted">
              Mengganti kata sandi akan mengeluarkan sesi di perangkat lain. Sesi ini tetap aktif.
            </p>
          </div>

          {success && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-[6px] border border-success/45 bg-success-soft px-3 py-2.5 text-[14px] font-medium leading-snug text-success"
            >
              <ShieldCheck className="mt-0.5 size-[18px] shrink-0" aria-hidden />
              <span>{success}</span>
            </div>
          )}

          {!online && (
            <div
              role="status"
              className="mt-4 rounded-[6px] border border-warning/55 bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning"
            >
              Perangkat sedang offline. Ganti kata sandi butuh koneksi internet. Data lokal dan
              antrean di perangkat ini tetap aman.
            </div>
          )}

          <form id="account-password-form" onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
            {formError && (
              <div
                role="alert"
                className="rounded-[6px] border border-danger/45 bg-danger-soft px-3 py-2.5 text-[14px] font-medium leading-snug text-danger"
              >
                {formError}
              </div>
            )}

            <PasswordField
              id="account-current-password"
              label="Kata sandi saat ini"
              autoComplete="current-password"
              value={values.current}
              visible={visible.current}
              error={fieldErrors.current}
              disabled={disabled}
              inputRef={currentPasswordRef}
              onChange={(value) => updateValue("current", value)}
              onToggleVisible={() => toggleVisible("current")}
            />
            <PasswordField
              id="account-new-password"
              label="Kata sandi baru"
              autoComplete="new-password"
              value={values.password}
              visible={visible.password}
              error={fieldErrors.password}
              disabled={disabled}
              onChange={(value) => updateValue("password", value)}
              onToggleVisible={() => toggleVisible("password")}
            />
            <p className="-mt-2 text-[12px] leading-snug text-muted">Minimal 8 karakter dan berbeda dari kata sandi saat ini.</p>
            <PasswordField
              id="account-confirm-password"
              label="Ulangi kata sandi baru"
              autoComplete="new-password"
              value={values.confirmation}
              visible={visible.confirmation}
              error={fieldErrors.confirmation}
              disabled={disabled}
              onChange={(value) => updateValue("confirmation", value)}
              onToggleVisible={() => toggleVisible("confirmation")}
            />

            <div className="mt-1 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-[6px] border border-line px-3.5 text-[14px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={disabled}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-brand px-4 text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
              >
                <KeyRound className="size-4" aria-hidden />
                {submitting ? "Menyimpan..." : online ? "Simpan kata sandi" : "Offline — tidak tersedia"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

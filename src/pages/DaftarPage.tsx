import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import AuthPageLayout, {
  AuthFieldError,
  AuthFormAlert,
  authInputClass,
} from "../components/auth/AuthPageLayout";
import TurnstileField from "../components/auth/TurnstileField";
import { useCurrentUser } from "../context/CurrentUserContext";
import { ApiError } from "../lib/api";
import { describeAuthError } from "../lib/auth-errors";
import { roleLandingPath } from "../lib/role-access";
import { TURNSTILE_FIELD, turnstileEnabled } from "../lib/turnstile";

type FieldErrors = Partial<
  Record<"name" | "storeName" | "email" | "password" | "passwordConfirmation", string>
>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function DaftarPage() {
  const { session, register } = useCurrentUser();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [website, setWebsite] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileError, setTurnstileError] = useState<string | undefined>(undefined);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const waitingForTurnstile = turnstileEnabled && !turnstileToken;

  // Pesan 422 Turnstile tetap tampil sampai submit berikutnya, walau token baru sudah datang.
  const handleTurnstileToken = (token: string | null) => setTurnstileToken(token);

  const clearFieldError = (field: keyof FieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: FieldErrors = {};
    const trimmedName = name.trim();
    const trimmedStore = storeName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName === "") {
      nextErrors.name = "Nama pemilik wajib diisi.";
    } else if (trimmedName.length > 100) {
      nextErrors.name = "Nama pemilik maksimal 100 karakter.";
    }

    if (trimmedStore === "") {
      nextErrors.storeName = "Nama toko wajib diisi.";
    } else if (trimmedStore.length > 60) {
      nextErrors.storeName = "Nama toko maksimal 60 karakter.";
    }

    if (trimmedEmail === "") {
      nextErrors.email = "Email wajib diisi.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    }

    if (password === "") {
      nextErrors.password = "Kata sandi wajib diisi.";
    } else if (password.length < 8) {
      nextErrors.password = "Kata sandi minimal 8 karakter.";
    }

    if (passwordConfirmation === "") {
      nextErrors.passwordConfirmation = "Konfirmasi kata sandi wajib diisi.";
    } else if (password !== passwordConfirmation) {
      nextErrors.passwordConfirmation = "Konfirmasi kata sandi tidak cocok.";
    }

    setFieldErrors(nextErrors);
    setFormError(null);
    setTurnstileError(undefined);
    if (Object.keys(nextErrors).length > 0) return;
    if (waitingForTurnstile) return;

    setSubmitting(true);
    try {
      const nextSession = await register({
        name: trimmedName,
        storeName: trimmedStore,
        email: trimmedEmail,
        password,
        passwordConfirmation,
        website,
        turnstileToken,
      });
      navigate(roleLandingPath[nextSession.user.role], { replace: true });
    } catch (error) {
      // Token Turnstile sekali pakai: minta yang baru untuk percobaan berikutnya.
      if (turnstileEnabled) {
        setTurnstileToken(null);
        setTurnstileReset((value) => value + 1);
      }
      if (error instanceof ApiError && error.kind === "validation") {
        const errors = error.errors;
        const turnstileMessage = errors[TURNSTILE_FIELD]?.[0];
        setTurnstileError(turnstileMessage);
        const next: FieldErrors = {};
        if (errors.name?.[0]) next.name = errors.name[0];
        if (errors.store_name?.[0]) next.storeName = errors.store_name[0];
        if (errors.email?.[0]) next.email = errors.email[0];
        if (errors.password?.[0]) next.password = errors.password[0];
        if (errors.password_confirmation?.[0]) {
          next.passwordConfirmation = errors.password_confirmation[0];
        }
        if (errors.website?.[0]) {
          setFormError(errors.website[0]);
        } else if (Object.values(next).some(Boolean)) {
          setFieldErrors(next);
        } else if (turnstileMessage) {
          // Pesan sudah tampil di bawah widget verifikasi.
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError(describeAuthError(error, "Gagal mendaftar. Coba lagi.", "mendaftar"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthPageLayout
      title="Daftar toko KasirFlow"
      description="Isi data pemilik dan toko. Setelah mendaftar Anda langsung masuk sebagai pemilik dan bisa mulai menambah produk."
    >
      {session && (
        <div
          role="status"
          className="mt-4 rounded-[6px] border border-warning/55 bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning"
        >
          Perangkat ini sedang masuk sebagai <strong>{session.user.email}</strong>. Mendaftar
          toko baru akan mengganti sesi di perangkat ini; data toko lama tetap tersimpan.
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-4">
        <AuthFormAlert message={formError} />

        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="daftar-website">Website</label>
          <input
            id="daftar-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="daftar-name" className="text-[14px] font-semibold">
            Nama pemilik
          </label>
          <input
            id="daftar-name"
            name="name"
            type="text"
            autoComplete="name"
            autoFocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearFieldError("name");
            }}
            placeholder="Nama lengkap Anda"
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "daftar-name-error" : undefined}
            className={`mt-1.5 ${authInputClass(Boolean(fieldErrors.name))}`}
          />
          <AuthFieldError id="daftar-name-error" message={fieldErrors.name} />
        </div>

        <div>
          <label htmlFor="daftar-store" className="text-[14px] font-semibold">
            Nama toko
          </label>
          <input
            id="daftar-store"
            name="store_name"
            type="text"
            autoComplete="organization"
            value={storeName}
            onChange={(event) => {
              setStoreName(event.target.value);
              clearFieldError("storeName");
            }}
            placeholder="Contoh: Warung Bu Sari"
            aria-invalid={Boolean(fieldErrors.storeName)}
            aria-describedby={fieldErrors.storeName ? "daftar-store-error" : undefined}
            className={`mt-1.5 ${authInputClass(Boolean(fieldErrors.storeName))}`}
          />
          <AuthFieldError id="daftar-store-error" message={fieldErrors.storeName} />
        </div>

        <div>
          <label htmlFor="daftar-email" className="text-[14px] font-semibold">
            Email
          </label>
          <input
            id="daftar-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              clearFieldError("email");
            }}
            placeholder="nama@tokoku.id"
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "daftar-email-error" : undefined}
            className={`mt-1.5 ${authInputClass(Boolean(fieldErrors.email))}`}
          />
          <AuthFieldError id="daftar-email-error" message={fieldErrors.email} />
        </div>

        <div>
          <label htmlFor="daftar-password" className="text-[14px] font-semibold">
            Kata sandi
          </label>
          <div className="relative mt-1.5">
            <input
              id="daftar-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError("password");
              }}
              placeholder="Minimal 8 karakter"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "daftar-password-error" : undefined}
              className={`${authInputClass(Boolean(fieldErrors.password))} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              aria-pressed={showPassword}
              title={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="size-5" aria-hidden />
              ) : (
                <Eye className="size-5" aria-hidden />
              )}
            </button>
          </div>
          <AuthFieldError id="daftar-password-error" message={fieldErrors.password} />
        </div>

        <div>
          <label htmlFor="daftar-password-confirm" className="text-[14px] font-semibold">
            Konfirmasi kata sandi
          </label>
          <input
            id="daftar-password-confirm"
            name="password_confirmation"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={passwordConfirmation}
            onChange={(event) => {
              setPasswordConfirmation(event.target.value);
              clearFieldError("passwordConfirmation");
            }}
            placeholder="Ulangi kata sandi"
            aria-invalid={Boolean(fieldErrors.passwordConfirmation)}
            aria-describedby={
              fieldErrors.passwordConfirmation ? "daftar-password-confirm-error" : undefined
            }
            className={`mt-1.5 ${authInputClass(Boolean(fieldErrors.passwordConfirmation))}`}
          />
          <AuthFieldError
            id="daftar-password-confirm-error"
            message={fieldErrors.passwordConfirmation}
          />
        </div>

        <TurnstileField
          id="daftar-turnstile"
          onToken={handleTurnstileToken}
          resetSignal={turnstileReset}
          error={turnstileError}
          hasToken={Boolean(turnstileToken)}
        />

        <button
          type="submit"
          disabled={submitting || waitingForTurnstile}
          className={`mt-1 inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-70 disabled:hover:bg-brand ${submitting ? "disabled:cursor-wait" : "disabled:cursor-not-allowed"}`}
        >
          {submitting ? "Mendaftar..." : "Daftar & masuk"}
        </button>
      </form>

      <div className="mt-4 space-y-2 border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
        <p>
          Sudah punya akun?{" "}
          <Link to="/masuk" className="font-semibold text-brand underline underline-offset-2">
            Masuk di sini
          </Link>
          .
        </p>
        <p>
          Lupa kata sandi?{" "}
          <Link to="/lupa-sandi" className="font-semibold text-brand underline underline-offset-2">
            Atur ulang kata sandi
          </Link>
          .
        </p>
      </div>
    </AuthPageLayout>
  );
}

import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import AuthPageLayout, {
  AuthFieldError,
  AuthFormAlert,
  AuthNotice,
  authInputClass,
} from "../components/auth/AuthPageLayout";
import { useCurrentUser } from "../context/CurrentUserContext";
import { ApiError, resetPasswordRequest } from "../lib/api";
import { describeAuthError } from "../lib/auth-errors";

type FieldErrors = Partial<Record<"password" | "passwordConfirmation", string>>;

export default function ResetSandiPage() {
  const [searchParams] = useSearchParams();
  const { session, clearLocalSession } = useCurrentUser();
  const token = (searchParams.get("token") ?? "").trim();
  const email = (searchParams.get("email") ?? "").trim();

  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const linkIncomplete = token === "" || email === "";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || linkIncomplete) return;

    const nextErrors: FieldErrors = {};
    if (password === "") {
      nextErrors.password = "Kata sandi baru wajib diisi.";
    } else if (password.length < 8) {
      nextErrors.password = "Kata sandi baru minimal 8 karakter.";
    }
    if (passwordConfirmation === "") {
      nextErrors.passwordConfirmation = "Konfirmasi kata sandi baru wajib diisi.";
    } else if (password !== passwordConfirmation) {
      nextErrors.passwordConfirmation = "Konfirmasi kata sandi baru tidak cocok.";
    }

    setFieldErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const response = await resetPasswordRequest({
        email,
        token,
        password,
        passwordConfirmation,
      });
      // Server sudah mencabut semua token akun ini. Bila perangkat ini masuk dengan
      // akun yang sama, keluarkan juga sesi lokalnya; akun lain tidak disentuh.
      if (session && session.user.email.toLowerCase() === email.toLowerCase()) {
        clearLocalSession();
      }
      setSuccessMessage(response.message);
    } catch (error) {
      if (error instanceof ApiError && error.kind === "validation") {
        const errors = error.errors;
        const next: FieldErrors = {};
        if (errors.password?.[0]) next.password = errors.password[0];
        if (errors.password_confirmation?.[0]) {
          next.passwordConfirmation = errors.password_confirmation[0];
        }
        if (errors.token?.[0]) {
          setFormError(errors.token[0]);
        } else if (errors.email?.[0]) {
          setFormError(errors.email[0]);
        } else if (Object.values(next).some(Boolean)) {
          setFieldErrors(next);
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError(
          describeAuthError(error, "Gagal mengatur ulang kata sandi. Coba lagi.", "mengatur ulang kata sandi"),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthPageLayout
      title="Buat kata sandi baru"
      description={
        linkIncomplete
          ? "Tautan atur ulang kata sandi tidak lengkap atau sudah tidak berlaku."
          : <>Untuk akun <strong className="font-semibold text-foreground">{email}</strong>. Semua sesi lama akan dikeluarkan setelah kata sandi diganti.</>
      }
    >
      {linkIncomplete ? (
        <div className="mt-5">
          <AuthFormAlert message="Tautan atur ulang tidak lengkap. Minta tautan baru dari halaman lupa kata sandi." />
          <Link
            to="/lupa-sandi"
            className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            Minta tautan baru
          </Link>
        </div>
      ) : successMessage ? (
        <>
          <AuthNotice>
            <p className="font-semibold">Kata sandi berhasil diubah.</p>
            <p className="mt-1">{successMessage}</p>
          </AuthNotice>
          <Link
            to="/masuk"
            className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            Masuk dengan kata sandi baru
          </Link>
        </>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-4">
          <AuthFormAlert message={formError} />

          <div>
            <label htmlFor="reset-password" className="text-[14px] font-semibold">
              Kata sandi baru
            </label>
            <div className="relative mt-1.5">
              <input
                id="reset-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                autoFocus
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((current) => ({ ...current, password: undefined }));
                  }
                }}
                placeholder="Minimal 8 karakter"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? "reset-password-error" : undefined}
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
            <AuthFieldError id="reset-password-error" message={fieldErrors.password} />
          </div>

          <div>
            <label htmlFor="reset-password-confirm" className="text-[14px] font-semibold">
              Konfirmasi kata sandi baru
            </label>
            <input
              id="reset-password-confirm"
              name="password_confirmation"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={passwordConfirmation}
              onChange={(event) => {
                setPasswordConfirmation(event.target.value);
                if (fieldErrors.passwordConfirmation) {
                  setFieldErrors((current) => ({ ...current, passwordConfirmation: undefined }));
                }
              }}
              placeholder="Ulangi kata sandi baru"
              aria-invalid={Boolean(fieldErrors.passwordConfirmation)}
              aria-describedby={
                fieldErrors.passwordConfirmation ? "reset-password-confirm-error" : undefined
              }
              className={`mt-1.5 ${authInputClass(Boolean(fieldErrors.passwordConfirmation))}`}
            />
            <AuthFieldError
              id="reset-password-confirm-error"
              message={fieldErrors.passwordConfirmation}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-wait disabled:opacity-70"
          >
            {submitting ? "Menyimpan..." : "Simpan kata sandi baru"}
          </button>
        </form>
      )}

      <p className="mt-4 border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
        <Link to="/masuk" className="font-semibold text-brand underline underline-offset-2">
          Kembali ke halaman masuk
        </Link>
      </p>
    </AuthPageLayout>
  );
}

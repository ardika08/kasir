import { useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import AuthPageLayout, {
  AuthFieldError,
  AuthFormAlert,
  AuthNotice,
  authInputClass,
} from "../components/auth/AuthPageLayout";
import TurnstileField from "../components/auth/TurnstileField";
import { ApiError, forgotPasswordRequest } from "../lib/api";
import { describeAuthError } from "../lib/auth-errors";
import { TURNSTILE_FIELD, turnstileEnabled } from "../lib/turnstile";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LupaSandiPage() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileError, setTurnstileError] = useState<string | undefined>(undefined);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const waitingForTurnstile = turnstileEnabled && !turnstileToken;

  // Pesan 422 Turnstile tetap tampil sampai submit berikutnya, walau token baru sudah datang.
  const handleTurnstileToken = (token: string | null) => setTurnstileToken(token);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    let nextError: string | undefined;
    if (trimmedEmail === "") {
      nextError = "Email wajib diisi.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextError = "Format email tidak valid.";
    }

    setFieldError(nextError);
    setFormError(null);
    setTurnstileError(undefined);
    if (nextError) return;
    if (waitingForTurnstile) return;

    setSubmitting(true);
    try {
      const response = await forgotPasswordRequest(trimmedEmail, turnstileToken);
      setSuccessMessage(response.message);
    } catch (error) {
      // Token Turnstile sekali pakai: minta yang baru untuk percobaan berikutnya.
      if (turnstileEnabled) {
        setTurnstileToken(null);
        setTurnstileReset((value) => value + 1);
      }
      if (error instanceof ApiError && error.kind === "validation") {
        const turnstileMessage = error.errors[TURNSTILE_FIELD]?.[0];
        setTurnstileError(turnstileMessage);
        const emailMessage = error.errors.email?.[0];
        if (emailMessage || !turnstileMessage) {
          setFieldError(emailMessage ?? "Format email tidak valid.");
        }
      } else {
        setFormError(
          describeAuthError(error, "Gagal meminta tautan atur ulang. Coba lagi.", "mengirim email"),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthPageLayout
      title="Atur ulang kata sandi"
      description="Masukkan email akun Anda. Jika email terdaftar, kami akan mengirim tautan untuk membuat kata sandi baru."
    >
      {successMessage ? (
        <AuthNotice>
          <p className="font-semibold">Periksa email Anda.</p>
          <p className="mt-1">{successMessage}</p>
        </AuthNotice>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-4">
          <AuthFormAlert message={formError} />
          <div>
            <label htmlFor="lupa-email" className="text-[14px] font-semibold">
              Email
            </label>
            <input
              id="lupa-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (fieldError) setFieldError(undefined);
              }}
              placeholder="nama@tokoku.id"
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? "lupa-email-error" : undefined}
              className={`mt-1.5 ${authInputClass(Boolean(fieldError))}`}
            />
            <AuthFieldError id="lupa-email-error" message={fieldError} />
          </div>

          <TurnstileField
            id="lupa-turnstile"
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
            {submitting ? "Mengirim..." : "Kirim tautan atur ulang"}
          </button>
        </form>
      )}

      <p className="mt-4 border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
        <Link
          to="/masuk"
          className="inline-flex items-center gap-1.5 font-semibold text-brand underline underline-offset-2"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Kembali ke halaman masuk
        </Link>
      </p>
    </AuthPageLayout>
  );
}

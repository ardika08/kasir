import { useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import AuthPageLayout, {
  AuthFieldError,
  AuthFormAlert,
  AuthNotice,
  authInputClass,
} from "../components/auth/AuthPageLayout";
import { ApiError, forgotPasswordRequest } from "../lib/api";
import { describeAuthError } from "../lib/auth-errors";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LupaSandiPage() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    if (nextError) return;

    setSubmitting(true);
    try {
      const response = await forgotPasswordRequest(trimmedEmail);
      setSuccessMessage(response.message);
    } catch (error) {
      if (error instanceof ApiError && error.kind === "validation") {
        setFieldError(error.errors.email?.[0] ?? "Format email tidak valid.");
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

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-wait disabled:opacity-70"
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

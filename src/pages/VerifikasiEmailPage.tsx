import { useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import AuthPageLayout, { AuthNotice } from "../components/auth/AuthPageLayout";
import { useCurrentUser } from "../context/CurrentUserContext";
import { resendVerificationRequest } from "../lib/api";
import { describeAuthError } from "../lib/auth-errors";

/**
 * Halaman hasil verifikasi. Tautan di email membuka API (signed + kedaluwarsa);
 * API menandai email terverifikasi lalu redirect ke sini dengan ?status=
 * berhasil | sudah | gagal.
 */
export default function VerifikasiEmailPage() {
  const [searchParams] = useSearchParams();
  const { session, refreshSession } = useCurrentUser();
  const status = searchParams.get("status");
  const verified = status === "berhasil" || status === "sudah";

  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Sesi di perangkat ini menyimpan status lama; segarkan agar pengingat hilang.
  const sessionToken = session?.token;
  useEffect(() => {
    if (verified && sessionToken) void refreshSession();
  }, [verified, sessionToken, refreshSession]);

  const handleResend = async () => {
    if (resending) return;
    setResending(true);
    setResendNotice(null);
    try {
      const response = await resendVerificationRequest();
      setResendNotice({ tone: "success", text: response.message });
    } catch (error) {
      setResendNotice({
        tone: "error",
        text: describeAuthError(error, "Gagal mengirim ulang email verifikasi.", "mengirim email"),
      });
    } finally {
      setResending(false);
    }
  };

  const canResend = !verified && session?.user.role === "owner" && session.user.email_verified === false;

  return (
    <AuthPageLayout
      title={verified ? "Email terverifikasi" : "Verifikasi email gagal"}
      description={
        verified
          ? "Terima kasih. Alamat email akun Anda sudah dikonfirmasi."
          : "Tautan mungkin salah, terpotong, atau sudah kedaluwarsa."
      }
    >
      <div className="mt-5">
        {verified ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-[6px] border border-success/45 bg-success-soft px-3 py-3 text-[14px] leading-relaxed text-success"
          >
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
            <p className="font-medium">
              {status === "sudah"
                ? "Email Anda sudah terverifikasi sebelumnya. Tidak ada yang perlu dilakukan lagi."
                : "Email berhasil diverifikasi."}
            </p>
          </div>
        ) : (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-danger/45 bg-danger-soft px-3 py-3 text-[14px] leading-relaxed text-danger"
          >
            <XCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
            <p className="font-medium">
              Tautan verifikasi tidak valid atau sudah kedaluwarsa. Minta email verifikasi baru
              lalu buka tautan terbarunya.
            </p>
          </div>
        )}

        {canResend && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resending}
              className="inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-wait disabled:opacity-70"
            >
              {resending ? "Mengirim..." : "Kirim ulang email verifikasi"}
            </button>
            {resendNotice && (
              <AuthNotice tone={resendNotice.tone === "error" ? "warning" : "success"}>
                {resendNotice.text}
              </AuthNotice>
            )}
          </div>
        )}

        {(verified || session) && (
          <Link
            to={session ? "/" : "/masuk"}
            className={
              verified
                ? "mt-4 inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                : "mt-3 inline-flex h-11 w-full items-center justify-center rounded-[6px] border border-line px-4 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            }
          >
            {session ? "Buka aplikasi" : "Masuk ke aplikasi"}
          </Link>
        )}

        {!verified && !session && (
          <p className="mt-4 text-[13px] leading-relaxed text-muted">
            Masuk ke akun Anda, lalu pilih <strong>Kirim ulang email</strong> pada pengingat di
            bagian atas aplikasi.{" "}
            <Link to="/masuk" className="font-semibold text-brand underline underline-offset-2">
              Masuk di sini
            </Link>
            .
          </p>
        )}
      </div>
    </AuthPageLayout>
  );
}

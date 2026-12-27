import { useEffect, useState } from "react";
import { MailWarning, X } from "lucide-react";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { ApiError, resendVerificationRequest } from "../../lib/api";

function describeResendError(error: unknown): string {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Perangkat sedang offline. Sambungkan internet untuk mengirim ulang email.";
  }
  if (error instanceof ApiError) {
    switch (error.kind) {
      case "offline":
        return "Perangkat sedang offline. Sambungkan internet untuk mengirim ulang email.";
      case "network":
      case "timeout":
      case "server":
        return "Server KasirFlow sedang tidak bisa dihubungi. Coba lagi beberapa saat lagi.";
      case "rate_limited":
        return "Terlalu banyak permintaan kirim ulang. Tunggu sebentar lalu coba lagi.";
      default:
        return error.message;
    }
  }
  return "Gagal mengirim ulang email verifikasi. Coba lagi.";
}

export default function EmailVerificationBanner() {
  const { session } = useCurrentUser();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(
    null,
  );

  const email = session?.user.email;

  useEffect(() => {
    setDismissed(false);
    setNotice(null);
  }, [email]);

  if (
    !session ||
    session.user.role !== "owner" ||
    session.user.email_verified !== false ||
    dismissed
  ) {
    return null;
  }

  const handleResend = async () => {
    if (sending) return;
    setSending(true);
    setNotice(null);
    try {
      const response = await resendVerificationRequest();
      setNotice({ tone: "success", text: response.message });
    } catch (error) {
      setNotice({ tone: "error", text: describeResendError(error) });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="status"
      className="border-b border-warning/55 bg-warning-soft px-4 py-2.5 text-[14px] leading-snug text-warning md:px-6"
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <MailWarning className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p className="min-w-[220px] flex-1">
          <span className="font-semibold">Email belum terverifikasi.</span> Cek kotak
          masuk atau folder spam untuk tautan verifikasi. Aplikasi tetap bisa dipakai
          selama belum diverifikasi.
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={sending}
            className="inline-flex h-11 items-center rounded-[6px] border border-warning/60 bg-surface px-3 text-[14px] font-semibold text-warning transition-colors hover:bg-surface-muted disabled:cursor-wait disabled:opacity-70"
          >
            {sending ? "Mengirim..." : "Kirim ulang email"}
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Tutup pengingat verifikasi email"
            title="Tutup pengingat"
            className="grid size-11 place-items-center rounded-[6px] transition-colors hover:bg-warning/15"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`mt-2 text-[13px] font-medium ${
            notice.tone === "error" ? "text-danger" : "text-warning"
          }`}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}

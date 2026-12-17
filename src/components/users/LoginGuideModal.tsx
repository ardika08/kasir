import { useEffect, useState } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, Copy, X } from "lucide-react";
import { copyToClipboard } from "../../lib/clipboard";

type LoginGuideModalProps = {
  onClose: () => void;
};

const steps = [
  {
    title: "Cek undangan",
    description: "Tautan undangan dikirim ke email pengguna. Pastikan alamat email sudah benar.",
  },
  {
    title: "Buka tautan undangan",
    description: "Tautan membuka halaman masuk KasirPro di browser ponsel atau komputer.",
  },
  {
    title: "Buat kata sandi",
    description: "Pengguna membuat kata sandi minimal 8 karakter, lalu melengkapi profilnya.",
  },
  {
    title: "Mulai bekerja",
    description: "Menu tampil otomatis sesuai peran. Pemilik bisa mengubah peran kapan saja.",
  },
];

const guideText = [
  "Cara masuk KasirPro:",
  "1. Cek email undangan dari toko.",
  "2. Buka tautan undangan yang dikirim.",
  "3. Buat kata sandi minimal 8 karakter dan lengkapi profil.",
  "4. Masuk ke KasirPro — menu otomatis menyesuaikan peran.",
  "",
  "Tautan undangan berlaku 7 hari. Hubungi pemilik toko jika tautan sudah kedaluwarsa.",
].join("\n");

export default function LoginGuideModal({ onClose }: LoginGuideModalProps) {
  const [copied, setCopied] = useState(false);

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

  const handleCopy = async () => {
    try {
      await copyToClipboard(guideText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const dialogRef = useFocusTrap<HTMLDivElement>();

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
        aria-labelledby="login-guide-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="login-guide-title" className="text-[18px] font-bold leading-tight">
              Cara Pengguna Baru Masuk
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Panduan singkat yang bisa dibagikan ke staf.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup panduan"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-5">
          <ol className="divide-y divide-line border-y border-line">
            {steps.map((step, index) => (
              <li key={step.title} className="flex min-h-[44px] items-start gap-3 py-3">
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-[6px] bg-brand text-[14px] font-bold text-on-brand"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[15px] font-semibold">{step.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <p className="mt-4 rounded-[6px] border border-warning/55 bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning">
            Tautan undangan berlaku <strong>7 hari</strong>. Minta pemilik mengirim ulang
            undangan jika tautan sudah kedaluwarsa.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
            {copied ? "Panduan tersalin" : "Salin panduan"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

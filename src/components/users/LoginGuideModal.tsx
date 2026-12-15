import { useEffect, useState } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import {
  Check,
  Copy,
  KeyRound,
  LayoutDashboard,
  Link2,
  Mail,
  X,
} from "lucide-react";
import { copyToClipboard } from "../../lib/clipboard";

type LoginGuideModalProps = {
  onClose: () => void;
};

const steps = [
  {
    icon: Mail,
    title: "Cek undangan",
    description:
      "Tautan undangan dikirim ke email pengguna. Pastikan alamat email sudah benar.",
  },
  {
    icon: Link2,
    title: "Buka tautan undangan",
    description:
      "Tautan membuka halaman masuk KasirPro di browser ponsel atau komputer.",
  },
  {
    icon: KeyRound,
    title: "Buat kata sandi",
    description:
      "Pengguna membuat kata sandi minimal 8 karakter, lalu melengkapi profilnya.",
  },
  {
    icon: LayoutDashboard,
    title: "Mulai bekerja",
    description:
      "Menu tampil otomatis sesuai peran. Pemilik bisa mengubah peran kapan saja.",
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
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm"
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
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <KeyRound className="size-5" />
            </span>
            <div>
              <h2 id="login-guide-title" className="text-[14px] font-semibold">
                Cara Pengguna Baru Masuk
              </h2>
              <p className="text-[11px] text-muted">
                Panduan singkat yang bisa dibagikan ke staf.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup panduan"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="px-4 py-4">
          <ol className="space-y-2.5">
            {steps.map((step, index) => {
              const Icon = step.icon;

              return (
                <li
                  key={step.title}
                  className="flex items-start gap-3 rounded-xl border border-line bg-surface-muted/40 p-3"
                >
                  <span className="relative grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-brand card-shadow">
                    <Icon className="size-4" />
                    <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-brand text-[8.5px] font-semibold text-white">
                      {index + 1}
                    </span>
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-[12px] font-semibold">{step.title}</p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                      {step.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-[10.5px] leading-relaxed text-warning">
            Tautan undangan berlaku <strong>7 hari</strong>. Minta pemilik mengirim ulang
            undangan jika tautan sudah kedaluwarsa.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3.5 text-[11.5px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            {copied ? (
              <Check className="size-3.5 text-success" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {copied ? "Panduan tersalin" : "Salin panduan"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg bg-brand px-4 text-[11.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

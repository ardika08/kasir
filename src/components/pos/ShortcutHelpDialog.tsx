import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";

type ShortcutItem = {
  shortcut: string;
  action: string;
};

// Hanya pintasan yang benar-benar ditangani di kode kasir (lihat handler
// keydown di ProductSearch, CartPanel, PaymentModal, dan KasirPage).
const shortcuts: ShortcutItem[] = [
  { shortcut: "F2", action: "Fokus ke pencarian produk" },
  { shortcut: "F3", action: "Buka pemindai barcode" },
  { shortcut: "F9", action: "Buka pembayaran" },
  { shortcut: "?", action: "Buka daftar pintasan ini" },
  { shortcut: "Ctrl+Z", action: "Urungkan tindakan terakhir (saat tombol Urungkan tampil)" },
  { shortcut: "Enter", action: "Bayar uang pas atau konfirmasi di pembayaran" },
  { shortcut: "Esc", action: "Tutup dialog · kembali ke Tunai · bersihkan pencarian" },
  { shortcut: "↑ ↓ Enter", action: "Pilih hasil pencarian lalu tambah" },
  { shortcut: "24*kopi", action: "Tambah banyak sekaligus (jumlah di depan nama)" },
];

export default function ShortcutHelpDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.setTimeout(() => closeRef.current?.focus(), 0);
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
        aria-labelledby="shortcut-title"
        className="w-full max-w-sm overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="shortcut-title" className="text-[18px] font-bold leading-tight">
              Pintasan Keyboard
            </h2>
            <p className="text-[13px] text-muted">Percepat kerja kasir tanpa mouse.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup daftar pintasan"
          >
            <X className="size-4" />
          </button>
        </div>

        <ul className="scrollbar-thin max-h-[60dvh] divide-y divide-line overflow-y-auto">
          {shortcuts.map((item) => (
            <li
              key={item.shortcut}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <span className="text-[14px] leading-relaxed">{item.action}</span>
              <kbd className="shrink-0 rounded-[4px] border border-line bg-surface px-1.5 py-0.5 text-[12px] font-semibold leading-none">
                {item.shortcut}
              </kbd>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[12px] text-muted">
          <span>Tekan Esc untuk menutup.</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded-[4px] border border-line bg-surface px-1.5 font-semibold">Esc</kbd>
            tutup
          </span>
        </div>
      </div>
    </div>
  );
}

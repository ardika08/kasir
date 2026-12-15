import { useEffect, useState } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, MessageCircle, Settings2, Store, X } from "lucide-react";
import type {
  CatalogSettings,
  CatalogWhatsAppMode,
} from "../../data/catalog-settings";
import { storeProfile } from "../../data/mock";

type CatalogSettingsModalProps = {
  settings: CatalogSettings;
  onSave: (settings: CatalogSettings) => void;
  onClose: () => void;
};

export default function CatalogSettingsModal({
  settings,
  onSave,
  onClose,
}: CatalogSettingsModalProps) {
  const [isActive, setIsActive] = useState(settings.isActive);
  const [mode, setMode] = useState<CatalogWhatsAppMode>(settings.whatsappMode);
  const [customNumber, setCustomNumber] = useState(settings.customNumber);
  const [error, setError] = useState<string | null>(null);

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

  const handleSave = () => {
    if (mode === "custom") {
      const digits = customNumber.replace(/\D/g, "");

      if (digits.length < 9 || digits.length > 15) {
        setError("Nomor WhatsApp tujuan harus 9–15 digit.");
        return;
      }
    }

    onSave({
      isActive,
      whatsappMode: mode,
      customNumber: mode === "custom" ? customNumber.trim() : settings.customNumber,
    });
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
        aria-labelledby="catalog-settings-title"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <Settings2 className="size-5" />
            </span>
            <div>
              <h2 id="catalog-settings-title" className="text-[14px] font-semibold">
                Pengaturan Katalog
              </h2>
              <p className="text-[11px] text-muted">
                Atur status katalog dan tujuan pesanan WhatsApp.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup pengaturan"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 px-4 py-4">
          <section className="rounded-xl border border-line bg-surface-muted/50 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12.5px] font-semibold">Katalog Online</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                  Saat aktif, pembeli bisa melihat produk dan mengirim pesanan lewat
                  link katalog.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="Aktifkan katalog online"
                onClick={() => setIsActive((current) => !current)}
                className={[
                  "relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand/30",
                  isActive ? "bg-brand" : "bg-line",
                ].join(" ")}
              >
                <span
                  className={[
                    "absolute top-0.5 grid size-5 place-items-center rounded-full bg-white shadow-sm transition-transform",
                    isActive ? "translate-x-[22px]" : "translate-x-0.5",
                  ].join(" ")}
                >
                  {isActive && <Check className="size-3 text-brand" strokeWidth={3} />}
                </span>
              </button>
            </div>
            <p
              className={[
                "mt-2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold",
                isActive ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
              ].join(" ")}
            >
              {isActive ? "Katalog aktif" : "Katalog nonaktif"}
            </p>
          </section>

          <section>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Nomor WhatsApp Tujuan
            </p>

            <div className="mt-2 space-y-2">
              <button
                type="button"
                aria-pressed={mode === "store"}
                onClick={() => {
                  setMode("store");
                  setError(null);
                }}
                className={[
                  "flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-colors",
                  mode === "store"
                    ? "border-brand bg-brand-soft/60"
                    : "border-line bg-surface hover:border-brand/30",
                ].join(" ")}
              >
                <span
                  className={[
                    "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
                    mode === "store" ? "bg-brand text-white" : "bg-surface-muted text-muted",
                  ].join(" ")}
                >
                  <Store className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold">Nomor toko</span>
                  <span className="block text-[11px] text-muted">{storeProfile.phone}</span>
                </span>
              </button>

              <button
                type="button"
                aria-pressed={mode === "custom"}
                onClick={() => setMode("custom")}
                className={[
                  "flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-colors",
                  mode === "custom"
                    ? "border-brand bg-brand-soft/60"
                    : "border-line bg-surface hover:border-brand/30",
                ].join(" ")}
              >
                <span
                  className={[
                    "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
                    mode === "custom" ? "bg-brand text-white" : "bg-surface-muted text-muted",
                  ].join(" ")}
                >
                  <MessageCircle className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold">Nomor lain</span>
                  <span className="block text-[11px] text-muted">
                    Teruskan pesanan ke nomor WhatsApp lain.
                  </span>
                </span>
              </button>
            </div>

            {mode === "custom" && (
              <div className="mt-2.5">
                <label
                  htmlFor="catalog-custom-number"
                  className="text-[11px] font-semibold text-muted"
                >
                  Nomor WhatsApp tujuan
                </label>
                <input
                  id="catalog-custom-number"
                  type="tel"
                  inputMode="tel"
                  value={customNumber}
                  onChange={(event) => {
                    setCustomNumber(event.target.value);
                    setError(null);
                  }}
                  maxLength={20}
                  placeholder="Contoh: 0812-7777-8888"
                  className={[
                    "mt-1 h-10 w-full rounded-lg border bg-surface-muted px-3 text-[12.5px] outline-none transition-colors focus:bg-surface focus:ring-2",
                    error
                      ? "border-danger focus:border-danger focus:ring-danger/10"
                      : "border-line focus:border-brand focus:ring-brand/10",
                  ].join(" ")}
                />
                {error ? (
                  <p className="mt-1 text-[10.5px] font-medium text-danger">{error}</p>
                ) : (
                  <p className="mt-1 text-[10.5px] text-muted">
                    Boleh format 08… atau 62…, tanpa spasi.
                  </p>
                )}
              </div>
            )}
          </section>

          {!isActive && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-[10.5px] leading-relaxed text-warning">
              Katalog nonaktif akan menampilkan halaman “Katalog sedang tutup” ke pembeli.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-line px-3.5 text-[11.5px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[11.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <Check className="size-3.5" strokeWidth={3} />
            Simpan Pengaturan
          </button>
        </div>
      </div>
    </div>
  );
}

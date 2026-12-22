import { useEffect, useState } from "react";
import { Check, Copy, Link2, MessageCircle, Store, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { ApiError } from "../../lib/api";
import type { AuthStore } from "../../lib/auth-session";
import { copyToClipboard } from "../../lib/clipboard";
import {
  isValidIndonesianPhone,
  updateCatalogSettings,
} from "../../lib/public-catalog-api";
import Switch from "../ui/Switch";

type CatalogSettingsModalProps = {
  store: AuthStore;
  onSaved: (patch: Partial<AuthStore>) => void;
  onClose: () => void;
};

type WhatsAppMode = "store" | "custom";

export default function CatalogSettingsModal({
  store,
  onSaved,
  onClose,
}: CatalogSettingsModalProps) {
  const storePhone = store.phone ?? "";
  const initialCustom = (store.catalog_whatsapp_number ?? "").trim();
  const [isActive, setIsActive] = useState(Boolean(store.catalog_active));
  const [mode, setMode] = useState<WhatsAppMode>(initialCustom !== "" ? "custom" : "store");
  const [customNumber, setCustomNumber] = useState(initialCustom);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const slug = store.catalog_slug ?? "";
  const catalogUrl =
    slug !== "" && typeof window !== "undefined"
      ? `${window.location.origin}/katalog/${encodeURIComponent(slug)}`
      : "";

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

  const handleSave = async () => {
    if (saving) return;

    if (mode === "custom" && !isValidIndonesianPhone(customNumber)) {
      setError("Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const response = await updateCatalogSettings({
        is_active: isActive,
        whatsapp_number: mode === "custom" ? customNumber.trim() : null,
      });

      onSaved({
        catalog_active: response.data.is_active,
        catalog_slug: response.data.catalog_slug ?? store.catalog_slug ?? null,
        catalog_whatsapp_number:
          mode === "custom" ? response.data.whatsapp_number : null,
      });
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldError =
          caught.errors.whatsapp_number?.[0] ?? caught.errors.is_active?.[0] ?? caught.message;
        setError(fieldError);
      } else {
        setError("Pengaturan gagal disimpan. Coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    if (!catalogUrl) return;

    try {
      await copyToClipboard(catalogUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Tautan gagal disalin. Coba lagi.");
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
        aria-labelledby="catalog-settings-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="catalog-settings-title" className="text-[18px] font-bold leading-tight">
              Pengaturan Katalog
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Atur status katalog dan tujuan pesanan WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup pengaturan"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-3 rounded-[6px] border border-line bg-surface-muted/60 px-3 py-3">
            <div className="min-w-0">
              <p id="catalog-active-label" className="text-[15px] font-semibold">
                Katalog Online
              </p>
              <p
                id="catalog-active-helper"
                className="mt-0.5 text-[13px] leading-relaxed text-muted"
              >
                Saat aktif, pembeli bisa melihat produk dan mengirim pesanan lewat link katalog.
              </p>
            </div>
            <Switch
              checked={isActive}
              onChange={setIsActive}
              aria-labelledby="catalog-active-label"
              aria-describedby="catalog-active-helper"
              className="ml-auto"
            />
          </div>

          <p className="mt-1.5 text-[13px] font-medium text-muted">
            {isActive ? (
              <span className="inline-flex items-center gap-1.5 text-success">
                <Check className="size-4" strokeWidth={2.5} aria-hidden />
                Katalog aktif
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-warning">
                Katalog nonaktif
              </span>
            )}
          </p>

          <div className="mt-4">
            <p className="text-[13px] font-semibold">Tautan Katalog</p>
            <div className="mt-1.5 flex items-stretch gap-2">
              <p className="flex min-w-0 flex-1 items-center rounded-[6px] border border-line bg-surface-muted/60 px-3 text-[13px] text-muted">
                <Link2 className="mr-2 size-4 shrink-0" aria-hidden />
                <span className="truncate">{catalogUrl || "Slug katalog belum tersedia."}</span>
              </p>
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={!catalogUrl}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                {copied ? (
                  <>
                    <Check className="size-4" aria-hidden />
                    Disalin
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden />
                    Salin tautan
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-[13px] font-semibold">Nomor WhatsApp Tujuan</p>

            <div className="mt-2 grid gap-2">
              <button
                type="button"
                aria-pressed={mode === "store"}
                onClick={() => {
                  setMode("store");
                  setError(null);
                }}
                className={[
                  "flex min-h-[44px] w-full items-center gap-2.5 rounded-[6px] border px-3 text-left transition-colors",
                  mode === "store"
                    ? "border-brand bg-brand-soft/40"
                    : "border-line bg-surface hover:bg-surface-muted",
                ].join(" ")}
              >
                <Store
                  className={[
                    "size-4 shrink-0",
                    mode === "store" ? "text-brand" : "text-muted",
                  ].join(" ")}
                  aria-hidden
                />
                <span className="min-w-0">
                  <span
                    className={[
                      "block text-[15px] font-semibold",
                      mode === "store" ? "text-brand" : "text-foreground",
                    ].join(" ")}
                  >
                    Nomor toko
                  </span>
                  <span className="block text-[13px] tabular text-muted">
                    {storePhone || "Nomor toko belum diatur"}
                  </span>
                </span>
                {mode === "store" && (
                  <Check
                    className="ml-auto size-4 shrink-0 text-brand"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                )}
              </button>

              <button
                type="button"
                aria-pressed={mode === "custom"}
                onClick={() => {
                  setMode("custom");
                  setError(null);
                }}
                className={[
                  "flex min-h-[44px] w-full items-center gap-2.5 rounded-[6px] border px-3 text-left transition-colors",
                  mode === "custom"
                    ? "border-brand bg-brand-soft/40"
                    : "border-line bg-surface hover:bg-surface-muted",
                ].join(" ")}
              >
                <MessageCircle
                  className={[
                    "size-4 shrink-0",
                    mode === "custom" ? "text-brand" : "text-muted",
                  ].join(" ")}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={[
                      "block text-[15px] font-semibold",
                      mode === "custom" ? "text-brand" : "text-foreground",
                    ].join(" ")}
                  >
                    Nomor lain
                  </span>
                  <span className="block text-[13px] text-muted">
                    Teruskan pesanan ke nomor WhatsApp lain.
                  </span>
                </span>
                {mode === "custom" && (
                  <Check
                    className="ml-auto size-4 shrink-0 text-brand"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                )}
              </button>
            </div>

            {mode === "custom" && (
              <div className="mt-3">
                <label
                  htmlFor="catalog-custom-number"
                  className="block text-[13px] font-semibold"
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
                    "mt-1.5 h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none",
                    error ? "border-danger" : "border-line",
                  ].join(" ")}
                />
                {error ? (
                  <p className="mt-1.5 text-[13px] font-medium text-danger" role="alert">
                    {error}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[13px] text-muted">
                    Boleh format 08... atau 62..., tanpa spasi.
                  </p>
                )}
              </div>
            )}
          </div>

          {!isActive && (
            <p className="mt-4 rounded-[6px] border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] leading-relaxed text-warning">
              Katalog nonaktif akan menampilkan halaman &quot;Katalog sedang tutup&quot; ke
              pembeli.
            </p>
          )}

          {error && mode !== "custom" && (
            <p
              role="alert"
              className="mt-3 rounded-[6px] border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-[6px] border border-line px-4 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Check className="size-4" strokeWidth={2.5} aria-hidden />
            {saving ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Copy,
  Info,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  Store,
} from "lucide-react";
import { Link } from "react-router-dom";
import Toast from "../components/ui/Toast";
import { catalogWhatsAppUrl } from "../data/catalog-settings";
import { categories, storeProfile } from "../data/mock";
import CatalogProductCard from "../components/catalog/CatalogProductCard";
import { useInventory } from "../hooks/useInventory";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { useCatalogSettings } from "../hooks/useCatalogSettings";
import { copyToClipboard } from "../lib/clipboard";
import { formatRupiah } from "../lib/format";
import { useTheme } from "../lib/hooks";

type CatalogToast = {
  tone: "success" | "error";
  message: string;
};

export default function CatalogPage() {
  useTheme();

  const { products } = useInventory();
  const { lines, getQuantity, addProduct, itemCount, subtotal } = useCatalogCart(products);
  const { settings, isActive, whatsappNumber } = useCatalogSettings();
  const [activeCategory, setActiveCategory] = useState("all");
  const [toast, setToast] = useState<CatalogToast | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const availableProducts = useMemo(
    () => products.filter((product) => product.isActive !== false && product.stock > 0),
    [products],
  );

  const visibleProducts =
    activeCategory === "all"
      ? availableProducts
      : availableProducts.filter((product) => product.categoryId === activeCategory);

  const availableCategories = useMemo(
    () =>
      categories
        .filter((category) => category.id !== "all")
        .map((category) => ({
          ...category,
          count: availableProducts.filter(
            (product) => product.categoryId === category.id,
          ).length,
        }))
        .filter((category) => category.count > 0),
    [availableProducts],
  );

  const handleCopyLink = async () => {
    try {
      await copyToClipboard(window.location.href);
      setToast({ tone: "success", message: "Tautan katalog disalin ke clipboard." });
    } catch {
      setToast({ tone: "error", message: "Tautan gagal disalin. Coba lagi." });
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    const title = `Katalog ${storeProfile.name}`;

    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url });
        setToast({ tone: "success", message: "Tautan katalog dibagikan." });
        return;
      }

      await copyToClipboard(url);
      setToast({ tone: "success", message: "Tautan katalog disalin ke clipboard." });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;

      try {
        await copyToClipboard(url);
        setToast({ tone: "success", message: "Tautan katalog disalin ke clipboard." });
      } catch {
        setToast({ tone: "error", message: "Tautan gagal dibagikan. Coba lagi." });
      }
    }
  };

  if (!isActive) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          <header className="rounded-2xl border border-line bg-surface p-5 text-center card-shadow sm:p-6">
            <span className="mx-auto grid size-14 place-items-center rounded-xl bg-brand text-lg font-bold tracking-wide text-white">
              {storeProfile.initials}
            </span>
            <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
              Katalog Online
            </p>
            <h1 className="mt-0.5 text-[23px] font-semibold tracking-tight">
              {storeProfile.name}
            </h1>
            <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[11.5px] text-muted">
              <MapPin className="size-3.5 shrink-0" />
              {storeProfile.address}
            </p>
            <span className="mt-3 inline-flex items-center gap-1 rounded-md bg-warning-soft px-2 py-1 text-[10px] font-semibold text-warning">
              <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
              Katalog nonaktif
            </span>
          </header>

          <main className="mt-4 rounded-2xl border border-line bg-surface px-6 py-12 text-center card-shadow">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-surface-muted text-muted">
              <Store className="size-7" />
            </span>
            <h2 className="mt-3 text-[15px] font-semibold">Katalog sedang tutup</h2>
            <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
              Toko belum menerima pesanan online saat ini. Hubungi toko melalui WhatsApp
              untuk memesan langsung.
            </p>
            <a
              href={catalogWhatsAppUrl(
                settings,
                `Halo ${storeProfile.name}, saya ingin memesan.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
            >
              <MessageCircle className="size-4" />
              Hubungi Toko
            </a>
          </main>

          <footer className="mt-8 border-t border-line pt-4 text-center">
            <p className="text-[10px] text-muted">
              Dibuat dengan <span className="font-semibold text-foreground">KasirPro</span> ·
              Lebih dari Sekadar Kasir.
            </p>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <div className={`mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 ${lines.length > 0 ? "pb-28" : "pb-8"}`}>
        <header className="rounded-2xl border border-line bg-surface p-4 card-shadow sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-brand text-lg font-bold tracking-wide text-white">
                {storeProfile.initials}
              </span>

              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Katalog Online
                </p>
                <h1 className="mt-0.5 text-[23px] font-semibold leading-tight tracking-tight sm:text-[27px]">
                  {storeProfile.name}
                </h1>
                <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                  <MapPin className="size-3.5 shrink-0" />
                  <span className="truncate">{storeProfile.address}</span>
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                  <Phone className="size-3.5 shrink-0" />
                  {whatsappNumber}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:shrink-0 sm:flex-row">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
              >
                <Share2 className="size-4" />
                Bagikan katalog
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-medium text-muted transition-colors hover:border-brand/30 hover:text-brand"
              >
                <Copy className="size-4" />
                Salin tautan
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl bg-surface-muted px-3 py-2.5">
            <Info className="mt-0.5 size-4 shrink-0 text-brand" />
            <p className="text-[11px] leading-relaxed text-muted">
              Silakan lihat produk di bawah ini. Pesanan diproses langsung oleh toko melalui
              WhatsApp.
            </p>
          </div>
        </header>

        <main className="mt-5">
          <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
            <div>
              <h2 className="text-[15px] font-semibold">Produk Tersedia</h2>
              <p className="text-[11px] text-muted">
                {visibleProducts.length} produk siap dipesan
              </p>
            </div>
          </div>

          <div className="scrollbar-thin -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className={[
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[11.5px] transition-colors",
                activeCategory === "all"
                  ? "bg-brand font-semibold text-white shadow-sm shadow-brand/20"
                  : "border border-line bg-surface font-medium text-muted hover:border-brand/30 hover:text-foreground",
              ].join(" ")}
            >
              Semua
              <span className="rounded bg-white/20 px-1 py-px text-[9.5px] font-medium text-white">
                {availableProducts.length}
              </span>
            </button>

            {availableCategories.map((category) => {
              const active = activeCategory === category.id;

              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setActiveCategory(category.id)}
                  className={[
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[11.5px] transition-colors",
                    active
                      ? "bg-brand font-semibold text-white shadow-sm shadow-brand/20"
                      : "border border-line bg-surface font-medium text-muted hover:border-brand/30 hover:text-foreground",
                  ].join(" ")}
                >
                  {category.name}
                  <span
                    className={[
                      "rounded px-1 py-px text-[9.5px] font-medium",
                      active ? "bg-white/20 text-white" : "bg-surface-muted text-muted",
                    ].join(" ")}
                  >
                    {category.count}
                  </span>
                </button>
              );
            })}
          </div>

          {visibleProducts.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
              <p className="text-[13px] font-medium">Belum ada produk tersedia</p>
              <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
                Produk yang aktif dan memiliki stok akan tampil di katalog ini.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {visibleProducts.map((product) => (
                <CatalogProductCard
                  key={product.id}
                  product={product}
                  quantity={getQuantity(product.id)}
                  onAdd={addProduct}
                />
              ))}
            </div>
          )}
        </main>

        <footer className="mt-8 border-t border-line pt-4 text-center">
          <p className="text-[10px] text-muted">
            Dibuat dengan <span className="font-semibold text-foreground">KasirPro</span> ·
            Lebih dari Sekadar Kasir.
          </p>
        </footer>
      </div>

      {lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div>
              <p className="text-[10.5px] text-muted">{itemCount} item dipilih</p>
              <p className="text-[15px] font-semibold tabular">{formatRupiah(subtotal)}</p>
            </div>
            <Link
              to="/katalog/keranjang"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
            >
              Lihat pesanan
              <ArrowRight className="size-4" strokeWidth={2.2} />
            </Link>
          </div>
        </div>
      )}

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}

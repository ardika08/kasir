import { useEffect, useMemo, useState } from "react";
import { ArrowRight, MapPin, Phone } from "lucide-react";
import { Link } from "react-router-dom";
import Toast from "../components/ui/Toast";
import { catalogWhatsAppUrl } from "../data/catalog-settings";
import { categories, storeProfile } from "../data/mock";
import CatalogProductCard from "../components/catalog/CatalogProductCard";
import { useInventory } from "../hooks/useInventory";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { useCatalogSettings } from "../hooks/useCatalogSettings";
import { copyToClipboard } from "../lib/clipboard";
import { formatNumber, formatRupiah } from "../lib/format";
import { useTheme } from "../lib/hooks";

type CatalogToast = {
  tone: "success" | "error";
  message: string;
};

export default function CatalogPage() {
  useTheme();

  const { products } = useInventory();
  const { lines, getQuantity, addProduct, increase, decrease, itemCount, subtotal } =
    useCatalogCart(products);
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

  if (!isActive) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          <header className="border-b border-line pb-5">
            <h1 className="text-[22px] font-bold leading-tight">{storeProfile.name}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
              <MapPin className="size-3.5 shrink-0" />
              {storeProfile.address}
            </p>
          </header>

          <main className="mt-5 border border-line bg-surface px-5 py-10 text-center">
            <p className="text-[16px] font-semibold">Katalog sedang tutup</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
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
              className="mt-5 inline-flex h-14 items-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              Hubungi Toko
            </a>
          </main>

          <footer className="mt-6 border-t border-line pt-4 text-center">
            <p className="text-[12px] text-muted">
              Pesan lewat <span className="font-semibold text-foreground">KasirPro</span> ·
              Lebih dari Sekadar Kasir.
            </p>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <div
        className={`mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 ${
          lines.length > 0 ? "pb-28" : "pb-8"
        }`}
      >
        <header className="border-b border-line pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold leading-tight sm:text-[22px]">
                {storeProfile.name}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">{storeProfile.address}</span>
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                <Phone className="size-3.5 shrink-0" />
                {whatsappNumber}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-11 items-center justify-center rounded-[6px] border border-line bg-surface px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              Salin tautan
            </button>
          </div>

          <p className="mt-2 text-[12px] text-muted">
            Silakan lihat produk di bawah ini. Pesanan diproses langsung oleh toko melalui
            WhatsApp.
          </p>
        </header>

        <main className="mt-3">
          <div className="flex items-stretch border-b border-line">
            <div
              className="-mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]"
              role="group"
              aria-label="Kategori produk"
            >
              <button
                type="button"
                aria-pressed={activeCategory === "all"}
                onClick={() => setActiveCategory("all")}
                className={[
                  "inline-flex h-11 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] transition-colors",
                  activeCategory === "all"
                    ? "border-brand font-bold text-brand"
                    : "border-transparent font-medium text-muted hover:text-foreground",
                ].join(" ")}
              >
                Semua
                <span className="text-[13px] font-medium text-muted tabular">
                  {availableProducts.length}
                </span>
              </button>

              {availableCategories.map((category) => {
                const active = activeCategory === category.id;

                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveCategory(category.id)}
                    className={[
                      "inline-flex h-11 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] transition-colors",
                      active
                        ? "border-brand font-bold text-brand"
                        : "border-transparent font-medium text-muted hover:text-foreground",
                    ].join(" ")}
                  >
                    {category.name}
                    <span className="text-[13px] font-medium text-muted tabular">
                      {category.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="sr-only" aria-live="polite">
            Menampilkan {visibleProducts.length} produk
          </p>

          {visibleProducts.length === 0 ? (
            <div className="grid place-items-center border-b border-line py-14 text-center">
              <div className="max-w-xs px-4">
                <p className="text-[16px] font-semibold">Belum ada produk tersedia</p>
                <p className="mt-1 text-[14px] text-muted">
                  Produk yang aktif dan memiliki stok akan tampil di katalog ini.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 border-l border-line sm:grid-cols-3 lg:grid-cols-4 [&>*]:border-b [&>*]:border-r [&>*]:border-line">
              {visibleProducts.map((product) => (
                <CatalogProductCard
                  key={product.id}
                  product={product}
                  quantity={getQuantity(product.id)}
                  onAdd={addProduct}
                  onIncrease={increase}
                  onDecrease={decrease}
                />
              ))}
            </div>
          )}
        </main>

        <footer className="mt-6 border-t border-line pt-4 text-center">
          <p className="text-[12px] text-muted">
            Pesan lewat <span className="font-semibold text-foreground">KasirPro</span> ·
            Lebih dari Sekadar Kasir.
          </p>
        </footer>
      </div>

      {lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-foreground bg-surface">
          <div className="mx-auto flex w-full max-w-6xl items-stretch gap-3 px-4 py-2 sm:px-6">
            <Link
              to="/katalog/keranjang"
              aria-label={`Lihat keranjang: ${formatNumber(itemCount)} barang, total ${formatRupiah(subtotal)}`}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[6px] px-2 text-left transition-colors hover:bg-surface-muted"
            >
              <span className="min-w-0">
                <span className="block text-[13px] text-muted tabular">
                  {formatNumber(itemCount)} barang
                </span>
                <span className="block truncate text-[22px] font-bold leading-tight tabular">
                  {formatRupiah(subtotal)}
                </span>
              </span>
              <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong">
                Lihat keranjang
                <ArrowRight className="size-4" strokeWidth={2.2} />
              </span>
            </Link>
          </div>
        </div>
      )}

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}

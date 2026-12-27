import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, MapPin, Phone } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import BrandLogo from "../components/brand/BrandLogo";
import CatalogProductCard from "../components/catalog/CatalogProductCard";
import CatalogUnavailable from "../components/catalog/CatalogUnavailable";
import ModifierPicker from "../components/pos/ModifierPicker";
import Toast from "../components/ui/Toast";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { CATALOG_MAX_QTY, catalogHasModifiers, catalogProductGroups } from "../lib/catalog-cart";
import { catalogProductUnit, type PublicCatalogProduct } from "../lib/public-catalog-api";
import { usePublicCatalog } from "../hooks/usePublicCatalog";
import { copyToClipboard } from "../lib/clipboard";
import { formatNumber, formatRupiah } from "../lib/format";
import { useTheme } from "../lib/hooks";

type CatalogToast = {
  tone: "success" | "error";
  message: string;
};

export default function CatalogPage() {
  useTheme();
  const { slug } = useParams();
  const { state, reload } = usePublicCatalog(slug);
  const products = state.status === "ready" ? state.catalog.products : null;
  const { lines, unavailable, getQuantity, addProduct, increase, decrease, itemCount, subtotal } =
    useCatalogCart(slug ?? "", products);
  const [toast, setToast] = useState<CatalogToast | null>(null);
  const [choosing, setChoosing] = useState<PublicCatalogProduct | null>(null);
  const closeChooser = useCallback(() => setChoosing(null), []);
  // Stabil selama panel terbuka (panel memakai groups sebagai dependensi efek).
  const choosingGroups = useMemo(() => (choosing ? catalogProductGroups(choosing) : []), [choosing]);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleCopyLink = async () => {
    try {
      await copyToClipboard(window.location.href);
      setToast({ tone: "success", message: "Tautan katalog disalin ke clipboard." });
    } catch {
      setToast({ tone: "error", message: "Tautan gagal disalin. Coba lagi." });
    }
  };

  if (state.status !== "ready") {
    return (
      <>
        {state.status === "error" ? (
          <CatalogUnavailable kind="error" message={state.message} onRetry={reload} />
        ) : (
          <CatalogUnavailable kind={state.status} />
        )}
      </>
    );
  }

  const { store } = state.catalog;
  const visibleProducts = products ?? [];
  const cartPath = `/katalog/${encodeURIComponent(slug ?? store.catalog_slug)}/keranjang`;

  return (
    <div className="min-h-dvh bg-background">
      <div
        className={`mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 ${
          lines.length > 0 || unavailable.length > 0 ? "pb-28" : "pb-8"
        }`}
      >
        <header className="border-b border-line pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              {store.logo_url && (
                <img
                  src={store.logo_url}
                  alt={`Logo ${store.name}`}
                  className="size-12 shrink-0 rounded-[6px] border border-line object-cover"
                />
              )}
              <div className="min-w-0">
                <h1 className="text-[22px] font-bold leading-tight sm:text-[22px]">
                  {store.name}
                </h1>
                {store.address && (
                  <p className="mt-1 flex items-start gap-1.5 text-[13px] text-muted">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" />
                    <span>{store.address}</span>
                  </p>
                )}
                {(store.whatsapp_number || store.phone) && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                    <Phone className="size-3.5 shrink-0" />
                    {store.whatsapp_number || store.phone}
                  </p>
                )}
              </div>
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
            Silakan lihat produk di bawah ini. Pesanan diproses langsung oleh toko.
          </p>
        </header>

        <main className="mt-3">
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
                  onAdd={(item) => addProduct(item)}
                  onIncrease={increase}
                  onDecrease={decrease}
                  hasModifiers={catalogHasModifiers(product)}
                  onChoose={setChoosing}
                />
              ))}
            </div>
          )}
        </main>

        <footer className="mt-6 border-t border-line pt-4 text-center">
          <p className="flex items-center justify-center gap-1.5 text-[12px] text-muted">
            <BrandLogo variant="mark" className="h-5 w-5 shrink-0" label={null} />
            <span>
              Dibuat dengan <span className="font-semibold text-foreground">KasirFlow</span>
            </span>
          </p>
        </footer>
      </div>

      {(lines.length > 0 || unavailable.length > 0) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-foreground bg-surface">
          <div className="mx-auto flex w-full max-w-6xl items-stretch gap-3 px-4 py-2 sm:px-6">
            <Link
              to={cartPath}
              aria-label={
                lines.length > 0
                  ? `Lihat keranjang: ${formatNumber(itemCount, 2)} barang, total ${formatRupiah(subtotal)}`
                  : `Lihat keranjang: ${unavailable.length} produk sudah habis`
              }
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[6px] px-2 text-left transition-colors hover:bg-surface-muted"
            >
              <span className="min-w-0">
                {lines.length > 0 ? (
                  <>
                    <span className="block text-[13px] text-muted tabular">
                      {formatNumber(itemCount, 2)} barang
                    </span>
                    {unavailable.length > 0 && (
                      <span className="block text-[12px] font-semibold text-danger">
                        {unavailable.length} produk habis perlu dihapus
                      </span>
                    )}
                    <span className="block truncate text-[22px] font-bold leading-tight tabular">
                      {formatRupiah(subtotal)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="block text-[13px] font-semibold text-danger">
                      Keranjang perlu dicek
                    </span>
                    <span className="block truncate text-[15px] font-semibold text-foreground">
                      {unavailable.length} produk sudah habis
                    </span>
                  </>
                )}
              </span>
              <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong">
                Lihat keranjang
                <ArrowRight className="size-4" strokeWidth={2.2} />
              </span>
            </Link>
          </div>
        </div>
      )}

      {choosing && (
        <ModifierPicker
          key={choosing.id}
          variant="buyer"
          productName={choosing.name}
          basePrice={choosing.price}
          unit={catalogProductUnit(choosing)}
          groups={choosingGroups}
          initialQty={1}
          maxQty={CATALOG_MAX_QTY}
          submitLabel="Tambah ke Keranjang"
          onClose={closeChooser}
          onSubmit={(modifiers, qty) => {
            addProduct(choosing, modifiers, qty);
            setChoosing(null);
            setToast({ tone: "success", message: `${choosing.name} ditambahkan ke keranjang.` });
          }}
        />
      )}

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}

import { ArrowLeft, ArrowRight, Minus, Plus, Trash2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import CatalogUnavailable from "../components/catalog/CatalogUnavailable";
import ProductPhoto from "../components/products/ProductPhoto";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { usePublicCatalog } from "../hooks/usePublicCatalog";
import { formatNumber, formatQty, formatRupiah } from "../lib/format";
import { useTheme } from "../lib/hooks";
import { CATALOG_MAX_QTY, catalogLineKey, catalogLineTotal } from "../lib/catalog-cart";
import { modifiersInlineLabel, modifiersTotal } from "../lib/modifiers";
import { catalogProductUnit } from "../lib/public-catalog-api";

export default function CatalogCartPage() {
  useTheme();
  const { slug } = useParams();
  const { state, reload } = usePublicCatalog(slug);
  const products = state.status === "ready" ? state.catalog.products : null;
  const { lines, unavailable, hydrated, increase, decrease, remove, removeUnavailable, itemCount, subtotal } =
    useCatalogCart(slug ?? "", products);

  if (state.status !== "ready") {
    return state.status === "error" ? (
      <CatalogUnavailable kind="error" message={state.message} onRetry={reload} />
    ) : (
      <CatalogUnavailable kind={state.status} />
    );
  }

  const { store } = state.catalog;
  const catalogPath = `/katalog/${encodeURIComponent(slug ?? store.catalog_slug)}`;

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to={catalogPath}
            className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-muted transition-colors hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Katalog
          </Link>
          <span className="truncate text-[13px] text-muted">{store.name}</span>
        </div>

        <div className="mt-2 border-b border-line pb-4">
          <h1 className="text-[22px] font-bold leading-tight">Keranjang Pesanan</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {lines.length > 0
              ? `${formatNumber(itemCount, 2)} item siap dipesan dari ${lines.length} produk.`
              : unavailable.length > 0
                ? "Ada produk yang sudah habis di keranjang."
                : "Belum ada produk yang dipilih."}
          </p>
        </div>

        {!hydrated ? (
          <div className="mt-6 grid place-items-center border border-line bg-surface px-6 py-16 text-center">
            <p className="text-[14px] text-muted" role="status">
              Memuat keranjang...
            </p>
          </div>
        ) : lines.length === 0 && unavailable.length === 0 ? (
          <div className="mt-6 grid place-items-center border border-dashed border-line bg-surface px-6 py-16 text-center">
            <p className="text-[16px] font-semibold">Keranjang masih kosong</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Kembali ke katalog dan tekan tombol tambah pada produk yang ingin dipesan.
            </p>
            <Link
              to={catalogPath}
              className="mt-5 inline-flex h-14 items-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <ArrowLeft className="size-[18px]" strokeWidth={2.2} />
              Lihat katalog
            </Link>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            {unavailable.length > 0 && (
              <section
                aria-label="Produk tidak tersedia"
                className="border border-danger/40 bg-danger-soft px-4 py-3"
              >
                <p className="text-[15px] font-semibold text-danger">
                  Ada produk yang sudah habis
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-danger">
                  Hapus produk berikut dari keranjang sebelum melanjutkan pesanan.
                </p>
                <ul className="mt-3 divide-y divide-danger/20 border-t border-danger/20">
                  {unavailable.map((line) => (
                    <li key={line.key} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold leading-snug text-foreground">
                          {line.name ?? "Produk tidak tersedia"}
                        </p>
                        {line.modifiers && line.modifiers.length > 0 && (
                          <p className="text-[13px] leading-snug text-foreground/85">
                            {modifiersInlineLabel(line.modifiers)}
                          </p>
                        )}
                        <p className="mt-0.5 text-[13px] text-danger">
                          <span className="font-semibold">Habis</span>
                          {line.qty > 0 ? ` · ${formatQty(line.qty, line.unit)}` : ""}
                        </p>
                        <p className="mt-0.5 text-[13px] leading-snug text-muted">
                          {line.reason === "modifier"
                            ? "Pilihan topping ini sudah habis. Hapus lalu pilih ulang dari katalog."
                            : "Produk ini sudah habis atau tidak dijual lagi."}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeUnavailable(line.key)}
                        className="grid size-11 shrink-0 place-items-center rounded-[6px] text-danger transition-colors hover:bg-danger-soft"
                        aria-label={`Hapus ${line.name ?? "produk tidak tersedia"} dari keranjang`}
                      >
                        <Trash2 className="size-[18px]" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {lines.length > 0 && (
              <section aria-label="Daftar pesanan" className="border border-line bg-surface">
                <ul className="divide-y divide-line">
                  {lines.map((line) => {
                    const { product, qty } = line;
                    const unit = catalogProductUnit(product);
                    const atQtyLimit = qty >= CATALOG_MAX_QTY;
                    const key = catalogLineKey(line);
                    const toppings = modifiersInlineLabel(line.modifiers);

                    return (
                      <li key={key} className="px-4 py-3">
                        <div className="flex items-start gap-3">
                          <ProductPhoto
                            src={product.image_url}
                            alt={`Foto ${product.name}`}
                            className="size-14 rounded-[6px] border border-line"
                            imageClassName="object-cover"
                            loading="lazy"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[15px] font-semibold leading-snug">
                                  {product.name}
                                </p>
                                {toppings && (
                                  <p className="text-[13px] leading-snug text-foreground/85">{toppings}</p>
                                )}
                                <p className="mt-0.5 text-[13px] text-muted tabular">
                                  {formatRupiah(product.price + modifiersTotal(line.modifiers))} / {unit}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => remove(key)}
                                className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                                aria-label={`Hapus ${product.name}`}
                              >
                                <Trash2 className="size-[18px]" />
                              </button>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="inline-flex items-center rounded-[6px] border border-line">
                                <button
                                  type="button"
                                  onClick={() => decrease(key)}
                                  className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                                  aria-label={`Kurangi jumlah ${product.name}`}
                                >
                                  <Minus className="size-[18px]" strokeWidth={2.4} />
                                </button>
                                <span className="min-w-10 px-1 text-center text-[16px] font-bold tabular">
                                  {formatQty(qty, unit)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => increase(key)}
                                  disabled={atQtyLimit}
                                  className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
                                  aria-label={`Tambah jumlah ${product.name}`}
                                  title={atQtyLimit ? "Batas jumlah tercapai" : "Tambah"}
                                >
                                  <Plus className="size-[18px]" strokeWidth={2.4} />
                                </button>
                              </div>

                              <div className="text-right">
                                <p className="text-[16px] font-bold tabular">
                                  {formatRupiah(catalogLineTotal(line))}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="border-t border-line px-4 py-2">
                  <Link
                    to={catalogPath}
                    className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-brand hover:underline"
                  >
                    <Plus className="size-4" />
                    Tambah produk lagi
                  </Link>
                </div>
              </section>
            )}

            {lines.length > 0 ? (
              <section aria-label="Ringkasan pesanan" className="border border-line bg-surface p-4">
                <dl className="text-[14px]">
                  <div className="flex items-center justify-between gap-3 text-muted">
                    <dt>Jumlah item</dt>
                    <dd className="font-semibold text-foreground tabular">
                      {formatNumber(itemCount, 2)} item
                    </dd>
                  </div>
                  <div className="mt-1 flex items-end justify-between gap-3 pt-2">
                    <dt className="text-[16px] font-semibold">Total</dt>
                    <dd className="garis-dua text-[clamp(2rem,3.4vw,2.5rem)] font-bold leading-none tabular">
                      {formatRupiah(subtotal)}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 text-[13px] leading-relaxed text-muted">
                  Total dihitung otomatis dari harga produk dan dikonfirmasi ulang oleh toko
                  saat pesanan diterima. Isi nama dan nomor WhatsApp pada langkah berikutnya.
                </p>

                {unavailable.length > 0 ? (
                  <>
                    <p
                      role="alert"
                      className="mt-3 rounded-[6px] border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] font-semibold leading-relaxed text-danger"
                    >
                      Hapus produk yang habis terlebih dahulu untuk melanjutkan.
                    </p>
                    <button
                      type="button"
                      disabled
                      className="mt-4 inline-flex h-14 w-full cursor-not-allowed items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[16px] font-bold text-on-brand opacity-60"
                    >
                      Lanjut isi data
                      <ArrowRight className="size-[18px]" strokeWidth={2.2} />
                    </button>
                  </>
                ) : (
                  <Link
                    to={`${catalogPath}/checkout`}
                    className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[16px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
                  >
                    Lanjut isi data
                    <ArrowRight className="size-[18px]" strokeWidth={2.2} />
                  </Link>
                )}
              </section>
            ) : (
              <Link
                to={catalogPath}
                className="inline-flex h-11 items-center gap-1.5 self-start text-[14px] font-semibold text-brand hover:underline"
              >
                <ArrowLeft className="size-4" />
                Kembali ke katalog
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

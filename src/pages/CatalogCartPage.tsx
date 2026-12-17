import { ArrowLeft, ArrowRight, Minus, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { storeProfile } from "../data/mock";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { useInventory } from "../hooks/useInventory";
import { formatNumber, formatRupiah } from "../lib/format";
import { useTheme } from "../lib/hooks";

export default function CatalogCartPage() {
  useTheme();

  const { products } = useInventory();
  const { lines, increase, decrease, remove, itemCount, subtotal } =
    useCatalogCart(products);

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/katalog"
            className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-muted transition-colors hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Katalog
          </Link>
          <span className="text-[13px] text-muted">{storeProfile.name}</span>
        </div>

        <div className="mt-2 border-b border-line pb-4">
          <h1 className="text-[22px] font-bold leading-tight">Keranjang Pesanan</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {lines.length > 0
              ? `${formatNumber(itemCount)} item siap dipesan dari ${lines.length} produk.`
              : "Belum ada produk yang dipilih."}
          </p>
        </div>

        {lines.length === 0 ? (
          <div className="mt-6 grid place-items-center border border-dashed border-line bg-surface px-6 py-16 text-center">
            <p className="text-[16px] font-semibold">Keranjang masih kosong</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Kembali ke katalog dan tekan tombol tambah pada produk yang ingin dipesan.
            </p>
            <Link
              to="/katalog"
              className="mt-5 inline-flex h-14 items-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <ArrowLeft className="size-[18px]" strokeWidth={2.2} />
              Lihat katalog
            </Link>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            <section aria-label="Daftar pesanan" className="border border-line bg-surface">
              <ul className="divide-y divide-line">
                {lines.map(({ product, qty }) => {
                  const atStockLimit = qty >= product.stock;

                  return (
                    <li key={product.id} className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[15px] font-semibold leading-snug">
                                {product.name}
                              </p>
                              <p className="mt-0.5 text-[13px] text-muted tabular">
                                {formatRupiah(product.price)} / {product.unit}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => remove(product.id)}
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
                                onClick={() => decrease(product.id)}
                                className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                                aria-label={`Kurangi jumlah ${product.name}`}
                              >
                                <Minus className="size-[18px]" strokeWidth={2.4} />
                              </button>
                              <span className="min-w-10 text-center text-[16px] font-bold tabular">
                                {formatNumber(qty)}
                              </span>
                              <button
                                type="button"
                                onClick={() => increase(product.id)}
                                disabled={atStockLimit}
                                className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
                                aria-label={`Tambah jumlah ${product.name}`}
                                title={atStockLimit ? "Stok tidak mencukupi" : "Tambah"}
                              >
                                <Plus className="size-[18px]" strokeWidth={2.4} />
                              </button>
                            </div>

                            <div className="text-right">
                              <p className="text-[16px] font-bold tabular">
                                {formatRupiah(product.price * qty)}
                              </p>
                              {atStockLimit && (
                                <p className="text-[13px] font-semibold text-warning">
                                  Maks. stok
                                </p>
                              )}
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
                  to="/katalog"
                  className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-brand hover:underline"
                >
                  <Plus className="size-4" />
                  Tambah produk lagi
                </Link>
              </div>
            </section>

            <section aria-label="Ringkasan pesanan" className="border border-line bg-surface p-4">
              <dl className="text-[14px]">
                <div className="flex items-center justify-between gap-3 text-muted">
                  <dt>Jumlah item</dt>
                  <dd className="font-semibold text-foreground tabular">
                    {formatNumber(itemCount)} item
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
                Total dihitung otomatis dari harga produk. Isi nama dan nomor WhatsApp pada
                langkah berikutnya untuk mengirim pesanan.
              </p>

              <Link
                to="/katalog/checkout"
                className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[16px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
              >
                Lanjut isi data
                <ArrowRight className="size-[18px]" strokeWidth={2.2} />
              </Link>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { storeProfile } from "../data/mock";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { useInventory } from "../hooks/useInventory";
import { formatRupiah } from "../lib/format";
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
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-brand"
          >
            <ArrowLeft className="size-3.5" />
            Katalog
          </Link>

          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-brand text-[10px] font-semibold text-white">
              {storeProfile.initials}
            </span>
            <span className="hidden text-[12px] font-medium sm:inline">
              {storeProfile.name}
            </span>
          </div>
        </div>

        <div className="mt-4">
          <h1 className="text-[22px] font-semibold tracking-tight sm:text-[26px]">
            Keranjang Pesanan
          </h1>
          <p className="mt-0.5 text-[12px] text-muted">
            {lines.length > 0
              ? `${itemCount} item siap dipesan dari ${lines.length} produk.`
              : "Belum ada produk yang dipilih."}
          </p>
        </div>

        {lines.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center card-shadow">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-surface-muted text-muted">
              <ShoppingBag className="size-7" />
            </span>
            <p className="mt-3 text-[13px] font-medium">Keranjang masih kosong</p>
            <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
              Kembali ke katalog dan tekan tombol tambah pada produk yang ingin dipesan.
            </p>
            <Link
              to="/katalog"
              className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
            >
              <ArrowLeft className="size-4" />
              Lihat katalog
            </Link>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            <section
              aria-label="Daftar pesanan"
              className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
            >
              <ul className="divide-y divide-line">
                {lines.map(({ product, qty }) => {
                  const atStockLimit = qty >= product.stock;

                  return (
                    <li key={product.id} className="px-4 py-3.5">
                      <div className="flex items-start gap-3">
                        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-muted text-xl">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="size-full object-cover"
                            />
                          ) : (
                            product.emoji
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[12.5px] font-medium">
                                {product.name}
                              </p>
                              <p className="mt-0.5 text-[10.5px] text-muted tabular">
                                {formatRupiah(product.price)} / {product.unit}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => remove(product.id)}
                              className="grid size-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                              aria-label={`Hapus ${product.name}`}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="inline-flex items-center overflow-hidden rounded-lg border border-line bg-surface">
                              <button
                                type="button"
                                onClick={() => decrease(product.id)}
                                className="grid size-8 place-items-center text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                                aria-label={`Kurangi jumlah ${product.name}`}
                              >
                                <Minus className="size-3.5" strokeWidth={2.5} />
                              </button>
                              <span className="min-w-8 text-center text-[12px] font-semibold tabular">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => increase(product.id)}
                                disabled={atStockLimit}
                                className="grid size-8 place-items-center text-muted transition-colors hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
                                aria-label={`Tambah jumlah ${product.name}`}
                                title={atStockLimit ? "Stok tidak mencukupi" : "Tambah"}
                              >
                                <Plus className="size-3.5" strokeWidth={2.5} />
                              </button>
                            </div>

                            <div className="text-right">
                              <p className="text-[13px] font-semibold tabular">
                                {formatRupiah(product.price * qty)}
                              </p>
                              {atStockLimit && (
                                <p className="text-[9.5px] text-warning">Maks. stok</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-line px-4 py-3">
                <Link
                  to="/katalog"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-brand hover:underline"
                >
                  <Plus className="size-3.5" />
                  Tambah produk lagi
                </Link>
              </div>
            </section>

            <section
              aria-label="Ringkasan pesanan"
              className="rounded-2xl border border-line bg-surface p-4 card-shadow"
            >
              <dl className="space-y-2 text-[12px]">
                <div className="flex items-center justify-between gap-3 text-muted">
                  <dt>Jumlah item</dt>
                  <dd className="font-medium text-foreground tabular">{itemCount} item</dd>
                </div>
                <div className="flex items-end justify-between gap-3 border-t border-dashed border-line pt-2.5">
                  <dt className="text-[13px] font-semibold">Total</dt>
                  <dd className="text-[22px] font-semibold leading-none tracking-tight text-brand tabular">
                    {formatRupiah(subtotal)}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 rounded-lg bg-surface-muted px-3 py-2 text-[10.5px] leading-relaxed text-muted">
                Total dihitung otomatis dari harga produk. Isi nama dan nomor WhatsApp pada
                langkah berikutnya untuk mengirim pesanan.
              </p>

              <Link
                to="/katalog/checkout"
                className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
              >
                Lanjut isi data
                <ArrowRight className="size-4" strokeWidth={2.2} />
              </Link>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

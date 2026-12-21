import { PackageSearch } from "lucide-react";
import type { ReportTopProduct } from "../../lib/reports-api";
import type { DateRange } from "../../lib/date-range";
import { formatNumber, formatRupiah } from "../../lib/format";

type TopProductsProps = {
  range: DateRange;
  products: ReportTopProduct[];
  loading?: boolean;
  localCount?: number;
};

export default function TopProducts({
  range,
  products,
  loading = false,
  localCount = 0,
}: TopProductsProps) {
  const sorted = [...products].sort((a, b) => b.qty - a.qty);
  const totalRevenue = sorted.reduce((total, product) => total + product.netSales, 0);
  const totalQty = sorted.reduce((total, product) => total + product.qty, 0);

  return (
    <section
      aria-label="Produk terlaris"
      className="flex min-w-0 flex-col border-t border-line"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 pt-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-bold leading-tight">Produk Terlaris</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {formatNumber(totalQty, 3)} terjual ·{" "}
            {range.start === range.end ? "hari ini" : "periode ini"}
          </p>
          {localCount > 0 && (
            <p className="mt-0.5 text-[12px] font-medium text-warning">
              Termasuk {formatNumber(localCount)} transaksi belum terkirim
            </p>
          )}
        </div>
        <p className="shrink-0 text-[13px] font-semibold text-muted tabular">
          {formatRupiah(totalRevenue)}
        </p>
      </div>

      {loading && sorted.length === 0 ? (
        <div className="grid flex-1 place-items-center py-12 text-center" role="status">
          <p className="text-[15px] font-medium text-muted">Memuat produk terlaris…</p>
        </div>
      ) : sorted.length === 0 ? (
        <div className="grid flex-1 place-items-center py-12 text-center">
          <div>
            <PackageSearch className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[15px] font-semibold">Belum ada penjualan</p>
            <p className="mx-auto mt-1 max-w-[14rem] text-[13px] leading-relaxed text-muted">
              Produk terlaris akan muncul setelah ada transaksi pada periode ini.
            </p>
          </div>
        </div>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-line">
            {sorted.map((product, index) => (
              <li key={`${product.productId ?? product.name}-${product.unit ?? ""}-${index}`}>
                <div className="grid min-h-[44px] grid-cols-[28px_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-0.5 py-2">
                  <span className="text-[13px] font-semibold tabular text-muted">
                    {index + 1}
                  </span>
                  <p className="min-w-0 truncate text-[15px] font-medium">{product.name}</p>
                  <p className="shrink-0 text-[13px] text-muted tabular">
                    {formatNumber(product.qty, 3)} {product.unit ?? ""}
                  </p>
                  <p className="shrink-0 text-right text-[15px] font-bold tabular text-brand">
                    {formatRupiah(product.netSales)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <p className="border-t border-line py-2.5 text-[13px] text-muted">
            Omzet dari {sorted.length} produk terlaris:{" "}
            <span className="font-semibold text-foreground tabular">
              {formatRupiah(totalRevenue)}
            </span>
          </p>
        </>
      )}
    </section>
  );
}

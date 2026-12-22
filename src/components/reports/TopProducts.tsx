import { PackageSearch } from "lucide-react";
import type { ReportTopProduct } from "../../lib/reports-api";
import type { DateRange } from "../../lib/date-range";
import { formatQty, formatRupiah } from "../../lib/format";

type TopProductsProps = {
  range: DateRange;
  products: ReportTopProduct[];
  totalCount: number;
  netSalesTotal: number;
  loading?: boolean;
};

function unitLabel(product: ReportTopProduct): string {
  return product.unit?.trim() || "tanpa satuan";
}

export default function TopProducts({
  range,
  products,
  totalCount,
  netSalesTotal,
  loading = false,
}: TopProductsProps) {
  const sorted = [...products].sort(
    (a, b) =>
      b.netSales - a.netSales || b.qty - a.qty || a.name.localeCompare(b.name),
  );
  const allCount = Math.max(totalCount, sorted.length);
  const hasMore = allCount > sorted.length;

  return (
    <section
      aria-label="Produk terlaris"
      className="flex min-w-0 flex-col border-t border-line"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 pt-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-bold leading-tight">Produk Terlaris</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {sorted.length > 0 ? `${allCount} produk · ` : ""}
            {range.start === range.end ? "hari ini" : "periode ini"}
          </p>
        </div>
        {sorted.length > 0 && (
          <div className="shrink-0 text-right">
            <p className="text-[12px] text-muted">Nilai produk terjual</p>
            <p className="text-[13px] font-semibold text-muted tabular">
              {formatRupiah(netSalesTotal)}
            </p>
            <p className="text-[13px] text-muted">
              {hasMore
                ? `${sorted.length} teratas dari ${allCount} produk`
                : "semua produk"}
            </p>
          </div>
        )}
      </div>

      {sorted.length > 0 && (
        <p className="mt-1 text-[13px] leading-snug text-muted text-pretty">
          Diurutkan menurut nilai rupiah, setelah diskon item dan sebelum diskon pesanan.
        </p>
      )}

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
        <ul className="mt-2 divide-y divide-line">
          {sorted.map((product, index) => (
            <li key={`${product.productId ?? product.name}-${product.unit ?? ""}-${index}`}>
              <div className="grid min-h-[44px] grid-cols-[28px_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-0.5 py-2">
                <span className="text-[13px] font-semibold tabular text-muted">{index + 1}</span>
                <p className="min-w-0 truncate text-[15px] font-medium">{product.name}</p>
                <p className="shrink-0 text-[13px] text-muted tabular">
                  {formatQty(product.qty, unitLabel(product))}
                </p>
                <p className="shrink-0 text-right text-[15px] font-bold tabular text-brand">
                  {formatRupiah(product.netSales)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

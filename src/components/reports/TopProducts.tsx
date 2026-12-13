import { BarChart3, PackageSearch, Trophy } from "lucide-react";
import { topProducts, type TopProduct } from "../../data/reports";
import type { DateRange } from "../../lib/date-range";
import { formatNumber, formatRupiah } from "../../lib/format";

type TopProductsProps = {
  range: DateRange;
  products?: TopProduct[];
};

export default function TopProducts({ range, products = topProducts }: TopProductsProps) {
  const sorted = [...products].sort((a, b) => b.qty - a.qty);
  const maxQty = Math.max(...sorted.map((product) => product.qty), 1);
  const totalRevenue = sorted.reduce((total, product) => total + product.revenue, 0);
  const totalQty = sorted.reduce((total, product) => total + product.qty, 0);

  return (
    <section
      aria-label="Produk terlaris"
      className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 card-shadow md:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
            Produk Terlaris
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <p className="text-[24px] font-semibold leading-none tracking-tight tabular">
              {formatNumber(totalQty)}
            </p>
            <span className="rounded-full bg-success-soft px-1.5 py-0.5 text-[12px] font-semibold text-success">
              terjual
            </span>
          </div>
          <p className="mt-1 text-[12.5px] text-muted">
            Diurutkan dari yang paling laku ·{" "}
            {range.start === range.end ? "hari ini" : "periode ini"}
          </p>
        </div>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-warning-soft text-warning">
          <Trophy className="size-[17px]" strokeWidth={1.9} />
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="grid flex-1 place-items-center py-10 text-center">
          <div>
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
              <PackageSearch className="size-6" />
            </span>
            <p className="mt-2.5 text-[14px] font-medium">Belum ada penjualan</p>
            <p className="mx-auto mt-1 max-w-[13rem] text-[12.5px] leading-relaxed text-muted">
              Produk terlaris akan muncul setelah ada transaksi pada periode ini.
            </p>
          </div>
        </div>
      ) : (
        <>
          <ul className="mt-4 flex-1 space-y-3">
            {sorted.map((product, index) => (
              <li key={product.productId}>
                <div className="flex items-center gap-2.5">
                  <span
                    className={[
                      "grid size-7 shrink-0 place-items-center rounded-md text-[12px] font-semibold",
                      index === 0
                        ? "bg-brand text-white"
                        : index < 3
                          ? "bg-brand-soft text-brand"
                          : "bg-surface-muted text-muted",
                    ].join(" ")}
                  >
                    {index + 1}
                  </span>
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surface-muted text-base">
                    {product.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[13px] font-medium">{product.name}</p>
                      <p className="shrink-0 text-[12px] font-medium text-muted tabular">
                        {formatNumber(product.qty)} {product.unit}
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{
                            width: `${Math.max(8, Math.round((product.qty / maxQty) * 100))}%`,
                          }}
                        />
                      </div>
                      <span className="shrink-0 text-[12px] font-medium text-muted tabular">
                        {formatRupiah(product.revenue)}
                      </span>
                    </div>
                  </div>
                  {index === 0 && (
                    <span className="shrink-0 rounded-full bg-warning-soft px-1.5 py-0.5 text-[12px] font-semibold text-warning">
                      Top
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-4 flex items-center gap-1 border-t border-dashed border-line pt-2.5 text-[12px] text-muted">
            <BarChart3 className="size-3 shrink-0" />
            Omzet dari {sorted.length} produk terlaris:{" "}
            <span className="font-semibold text-foreground">{formatRupiah(totalRevenue)}</span>
          </p>
        </>
      )}
    </section>
  );
}

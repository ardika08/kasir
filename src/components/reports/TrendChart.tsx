import { useMemo, useState } from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import {
  dailyTrend,
  monthlyTrend,
  previousDailyTrend,
  previousMonthlyTrend,
  type TrendPoint,
} from "../../data/reports";
import { formatRangeLabel, type DateRange } from "../../lib/date-range";
import { formatRupiah } from "../../lib/format";

type ChartMode = "daily" | "monthly";

type TrendChartProps = {
  range: DateRange;
};

function formatCompact(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })}jt`;
  }

  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}rb`;
  }

  return String(value);
}

type Point = { x: number; y: number };

function buildSmoothPath(points: Point[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${p2.x} ${p2.y}`;
  }

  return path;
}

function mapPoints(series: TrendPoint[], maxValue: number): Point[] {
  if (series.length === 1) {
    return [{ x: 50, y: 100 - (series[0].value / maxValue) * 100 }];
  }

  return series.map((point, index) => ({
    x: (index / (series.length - 1)) * 100,
    y: 100 - (point.value / maxValue) * 100,
  }));
}

export default function TrendChart({ range }: TrendChartProps) {
  const [mode, setMode] = useState<ChartMode>("daily");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const series = mode === "daily" ? dailyTrend : monthlyTrend;
  const previousSeries = mode === "daily" ? previousDailyTrend : previousMonthlyTrend;

  const { currentPoints, previousPoints, yMax, total, previousTotal, delta } = useMemo(() => {
    const maxValue = Math.max(
      ...series.map((point) => point.value),
      ...previousSeries.map((point) => point.value),
      1,
    );
    const roundedMax = Math.ceil(maxValue / 100_000) * 100_000;
    const currentSum = series.reduce((sum, point) => sum + point.value, 0);
    const previousSum = previousSeries.reduce((sum, point) => sum + point.value, 0);

    return {
      currentPoints: mapPoints(series, roundedMax),
      previousPoints: mapPoints(previousSeries, roundedMax),
      yMax: roundedMax,
      total: currentSum,
      previousTotal: previousSum,
      delta: previousSum > 0 ? ((currentSum - previousSum) / previousSum) * 100 : 0,
    };
  }, [series, previousSeries]);

  const currentPath = buildSmoothPath(currentPoints);
  const previousPath = buildSmoothPath(previousPoints);
  const areaPath = `${currentPath} L 100 100 L 0 100 Z`;

  const periodLabel = mode === "daily" ? "7 hari terakhir" : "6 bulan terakhir";
  const activePoint = activeIndex !== null ? series[activeIndex] : null;
  const activePrevious = activeIndex !== null ? previousSeries[activeIndex] : null;
  const activePosition = activeIndex !== null ? currentPoints[activeIndex] : null;

  const tooltipStyle =
    activePosition !== null
      ? activeIndex === 0
        ? { left: `${activePosition.x}%`, top: `${activePosition.y}%`, transform: "translate(0, -110%)" }
        : activeIndex === series.length - 1
          ? {
              left: `${activePosition.x}%`,
              top: `${activePosition.y}%`,
              transform: "translate(-100%, -110%)",
            }
          : {
              left: `${activePosition.x}%`,
              top: `${activePosition.y}%`,
              transform: "translate(-50%, -110%)",
            }
      : undefined;

  return (
    <section
      aria-label="Tren penjualan"
      className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 card-shadow md:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
            Tren Penjualan
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <p className="text-[24px] font-semibold leading-none tracking-tight tabular md:text-[27px]">
              {formatRupiah(total)}
            </p>
            <span className="inline-flex items-center gap-0.5 rounded-full bg-success-soft px-1.5 py-0.5 text-[12px] font-semibold text-success">
              <TrendingUp className="size-2.5" strokeWidth={2.5} />
              {delta.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
            </span>
          </div>
          <p className="mt-1 text-[12.5px] text-muted">
            {periodLabel} · {formatRangeLabel(range)}
          </p>
        </div>

        <div
          className="flex items-center gap-0.5 rounded-lg border border-line bg-surface-muted p-0.5"
          role="group"
          aria-label="Tampilan grafik"
        >
          <button
            type="button"
            aria-pressed={mode === "daily"}
            onClick={() => {
              setMode("daily");
              setActiveIndex(null);
            }}
            className={[
              "h-7 rounded-md px-2.5 text-[12px] transition-colors",
              mode === "daily"
                ? "bg-surface font-semibold text-brand shadow-sm"
                : "font-medium text-muted hover:text-foreground",
            ].join(" ")}
          >
            Harian
          </button>
          <button
            type="button"
            aria-pressed={mode === "monthly"}
            onClick={() => {
              setMode("monthly");
              setActiveIndex(null);
            }}
            className={[
              "h-7 rounded-md px-2.5 text-[12px] transition-colors",
              mode === "monthly"
                ? "bg-surface font-semibold text-brand shadow-sm"
                : "font-medium text-muted hover:text-foreground",
            ].join(" ")}
          >
            Bulanan
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-4 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-brand" />
          Periode ini
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-warning" />
          Periode lalu
        </span>
      </div>

      {series.length === 0 ? (
        <div className="grid min-h-52 flex-1 place-items-center py-8 text-center">
          <div>
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
              <BarChart3 className="size-6" />
            </span>
            <p className="mt-2.5 text-[14px] font-medium">Belum ada data penjualan</p>
            <p className="mt-1 text-[12.5px] text-muted">
              Grafik akan muncul setelah ada transaksi pada periode ini.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-4 flex min-w-0 gap-2">
            <div className="relative h-[170px] w-10 shrink-0 sm:h-[200px]">
              {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
                <span
                  key={ratio}
                  className="absolute right-0 -translate-y-1/2 text-[12px] tabular text-muted"
                  style={{ top: `${(1 - ratio) * 100}%` }}
                >
                  {formatCompact(yMax * ratio)}
                </span>
              ))}
            </div>

            <div className="min-w-0 flex-1">
              <div className="relative h-[170px] sm:h-[200px]">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full overflow-visible"
                  aria-hidden
                >
                  <defs>
                    <linearGradient id="trend-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {[0, 25, 50, 75, 100].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      y1={y}
                      x2="100"
                      y2={y}
                      stroke="var(--line)"
                      strokeWidth="1"
                      strokeDasharray="3 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                  <path d={areaPath} fill="url(#trend-area)" />
                  <path
                    d={previousPath}
                    fill="none"
                    stroke="var(--warning)"
                    strokeWidth="1.6"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    opacity="0.8"
                  />
                  <path
                    d={currentPath}
                    fill="none"
                    stroke="var(--brand)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                {currentPoints.map((point, index) => (
                  <span
                    key={`dot-${series[index].label}`}
                    className={[
                      "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface transition-all",
                      activeIndex === index
                        ? "size-2.5 bg-brand shadow-sm shadow-brand/40"
                        : "size-1.5 bg-brand",
                    ].join(" ")}
                    style={{ left: `${point.x}%`, top: `${point.y}%` }}
                  />
                ))}

                <div className="absolute inset-0 flex">
                  {series.map((point, index) => (
                    <button
                      key={`hit-${mode}-${point.label}`}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseLeave={() => setActiveIndex(null)}
                      onFocus={() => setActiveIndex(index)}
                      onBlur={() => setActiveIndex(null)}
                      onClick={() => setActiveIndex(activeIndex === index ? null : index)}
                      aria-label={`${point.fullLabel}: ${formatRupiah(point.value)}`}
                      className="h-full flex-1 rounded-sm outline-none focus-visible:bg-brand/5"
                    />
                  ))}
                </div>

                {activePoint && activePosition && (
                  <>
                    <span
                      className="pointer-events-none absolute inset-y-0 w-px bg-brand/25"
                      style={{ left: `${activePosition.x}%` }}
                    />
                    <span
                      className="pointer-events-none absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand"
                      style={{ left: `${activePosition.x}%`, top: `${activePosition.y}%` }}
                    />
                    <div
                      className="pointer-events-none absolute z-20 min-w-36 rounded-lg border border-line bg-surface px-2.5 py-2 text-[12px] shadow-lg shadow-black/10 dark:shadow-black/40"
                      style={tooltipStyle}
                      role="status"
                    >
                      <p className="text-[12px] font-medium uppercase tracking-wide text-muted">
                        {activePoint.fullLabel}
                      </p>
                      <p className="mt-1 flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1 text-muted">
                          <span className="size-1.5 rounded-full bg-brand" />
                          Periode ini
                        </span>
                        <span className="font-semibold tabular text-foreground">
                          {formatRupiah(activePoint.value)}
                        </span>
                      </p>
                      {activePrevious && (
                        <p className="mt-0.5 flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1 text-muted">
                            <span className="size-1.5 rounded-full bg-warning" />
                            Periode lalu
                          </span>
                          <span className="font-medium tabular text-muted">
                            {formatRupiah(activePrevious.value)}
                          </span>
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="mt-2 grid" style={{ gridTemplateColumns: `repeat(${series.length}, 1fr)` }}>
                {series.map((point) => (
                  <span
                    key={`label-${mode}-${point.label}`}
                    className="truncate text-center text-[12px] font-medium text-muted"
                  >
                    {point.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-dashed border-line pt-2.5">
            <span className="text-[12px] text-muted">
              Total {mode === "daily" ? "7 hari" : "6 bulan"} · periode lalu{" "}
              {formatRupiah(previousTotal)}
            </span>
            <span className="text-[13px] font-semibold tabular">{formatRupiah(total)}</span>
          </div>
        </>
      )}
    </section>
  );
}

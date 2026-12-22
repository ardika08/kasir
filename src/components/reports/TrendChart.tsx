import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { BarChart3 } from "lucide-react";
import {
  MONTHLY_MODE_MIN_DAYS,
  WEEKLY_MODE_MIN_DAYS,
  previousPeriodRange,
  type ReportTrendPoint,
} from "../../lib/reports-api";
import { formatRangeLabel, rangeDayCount, type DateRange } from "../../lib/date-range";
import { formatRupiah } from "../../lib/format";

type ChartMode = "daily" | "weekly" | "monthly";

type TrendChartProps = {
  range: DateRange;
  dailySeries: ReportTrendPoint[];
  weeklySeries: ReportTrendPoint[];
  monthlySeries: ReportTrendPoint[];
  previousDailySeries: ReportTrendPoint[];
  previousWeeklySeries: ReportTrendPoint[];
  previousMonthlySeries: ReportTrendPoint[];
  comparisonUnavailable?: boolean;
  loading?: boolean;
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

/**
 * Kurva monoton (Fritsch–Carlson): tidak pernah melewati nilai titik di
 * antaranya, jadi tidak ada lonjakan/overshoot di bawah nol atau di atas puncak.
 */
function buildSmoothPath(points: Point[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const count = points.length;
  const dx: number[] = [];
  const slopes: number[] = [];

  for (let index = 0; index < count - 1; index += 1) {
    dx[index] = points[index + 1].x - points[index].x;
    slopes[index] =
      dx[index] === 0 ? 0 : (points[index + 1].y - points[index].y) / dx[index];
  }

  const tangents: number[] = new Array(count);
  tangents[0] = slopes[0];
  tangents[count - 1] = slopes[count - 2];

  for (let index = 1; index < count - 1; index += 1) {
    if (slopes[index - 1] * slopes[index] <= 0) {
      tangents[index] = 0;
    } else {
      const average = (slopes[index - 1] + slopes[index]) / 2;
      const limit = 3 * Math.min(Math.abs(slopes[index - 1]), Math.abs(slopes[index]));
      tangents[index] = Math.sign(average) * Math.min(Math.abs(average), limit);
    }
  }

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 0; index < count - 1; index += 1) {
    const h = dx[index];
    const cp1x = points[index].x + h / 3;
    const cp1y = points[index].y + (tangents[index] * h) / 3;
    const cp2x = points[index + 1].x - h / 3;
    const cp2y = points[index + 1].y - (tangents[index + 1] * h) / 3;
    path += ` C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${points[index + 1].x} ${points[index + 1].y}`;
  }

  return path;
}

function mapPoints(series: ReportTrendPoint[], maxValue: number): Point[] {
  if (series.length === 1) {
    return [{ x: 50, y: 100 - (series[0].value / maxValue) * 100 }];
  }

  return series.map((point, index) => ({
    x: (index / (series.length - 1)) * 100,
    y: 100 - (point.value / maxValue) * 100,
  }));
}

export default function TrendChart({
  range,
  dailySeries,
  weeklySeries,
  monthlySeries,
  previousDailySeries,
  previousWeeklySeries,
  previousMonthlySeries,
  comparisonUnavailable = false,
  loading = false,
}: TrendChartProps) {
  const [mode, setMode] = useState<ChartMode>("daily");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const pointRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const plotRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const days = rangeDayCount(range);
  const modeOptions: { mode: ChartMode; label: string }[] = [
    { mode: "daily", label: "Harian" },
    ...(days >= WEEKLY_MODE_MIN_DAYS ? [{ mode: "weekly" as const, label: "Mingguan" }] : []),
    ...(days >= MONTHLY_MODE_MIN_DAYS && monthlySeries.length >= 2
      ? [{ mode: "monthly" as const, label: "Bulanan" }]
      : []),
  ];
  const activeMode = modeOptions.some((option) => option.mode === mode) ? mode : "daily";

  const series =
    activeMode === "weekly"
      ? weeklySeries
      : activeMode === "monthly"
        ? monthlySeries
        : dailySeries;
  const previousSeries =
    activeMode === "weekly"
      ? previousWeeklySeries
      : activeMode === "monthly"
        ? previousMonthlySeries
        : previousDailySeries;
  const previousRange = useMemo(() => previousPeriodRange(range), [range]);
  const comparisonLabel = formatRangeLabel(previousRange);
  const comparisonDays = rangeDayCount(previousRange);

  useEffect(() => {
    setActiveIndex(null);
    setFocusedIndex(null);
    pointRefs.current = [];
  }, [activeMode, range.start, range.end]);

  const { currentPoints, previousPoints, yMax, previousTotal, delta } = useMemo(() => {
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
      previousTotal: previousSum,
      delta: previousSum > 0 ? ((currentSum - previousSum) / previousSum) * 100 : 0,
    };
  }, [series, previousSeries]);

  const currentPath = buildSmoothPath(currentPoints);
  const previousPath = buildSmoothPath(previousPoints);

  const unitLabel =
    activeMode === "monthly" ? "bulan" : activeMode === "weekly" ? "minggu" : "hari";
  const activePoint = activeIndex !== null ? series[activeIndex] : null;
  const activePrevious = activeIndex !== null ? previousSeries[activeIndex] : null;
  const activePosition = activeIndex !== null ? currentPoints[activeIndex] : null;
  const activeTabIndex = activeIndex !== null && activeIndex < series.length ? activeIndex : 0;
  const labelStep = Math.max(1, Math.ceil(series.length / 8));

  const tooltipStyle =
    activePosition !== null
      ? {
          left: `${activePosition.x}%`,
          top: `${activePosition.y}%`,
          transform: `${
            activePosition.x < 25
              ? "translateX(0)"
              : activePosition.x > 75
                ? "translateX(-100%)"
                : "translateX(-50%)"
          } ${
            activePosition.y < 50 ? "translateY(12px)" : "translateY(calc(-100% - 12px))"
          }`,
        }
      : undefined;

  const handlePointKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let next: number | null = null;

    if (event.key === "ArrowRight") next = Math.min(series.length - 1, index + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = series.length - 1;

    if (next === null) return;
    event.preventDefault();
    setActiveIndex(next);
    pointRefs.current[next]?.focus();
  };

  const indexFromPointer = (clientX: number): number | null => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || series.length === 0) return null;
    if (series.length === 1) return 0;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(ratio * (series.length - 1));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const index = indexFromPointer(event.clientX);
    if (index === null) return;
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveIndex(index);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current && event.pointerType !== "mouse") return;
    const index = indexFromPointer(event.clientX);
    if (index !== null) setActiveIndex(index);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && !draggingRef.current) setActiveIndex(null);
  };

  const modeTab = (active: boolean) =>
    [
      "-mb-px inline-flex h-11 shrink-0 items-center border-b-[3px] px-3 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px]",
      active
        ? "border-brand font-bold text-brand"
        : "border-transparent font-medium text-muted hover:text-foreground",
    ].join(" ");

  return (
    <section
      aria-label={`Tren penjualan per ${unitLabel}`}
      className="flex min-w-0 flex-col border-t border-line"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 pt-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-bold leading-tight">Tren Penjualan</h2>
          <p className="mt-0.5 text-[13px] text-muted">{formatRangeLabel(range)}</p>
        </div>

        <div
          className="flex items-center gap-0.5 border-b border-line"
          role="group"
          aria-label="Granularitas grafik"
        >
          {modeOptions.map((option) => (
            <button
              key={option.mode}
              type="button"
              aria-pressed={activeMode === option.mode}
              onClick={() => setMode(option.mode)}
              className={modeTab(activeMode === option.mode)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {series.length > 0 && (
        <>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {comparisonUnavailable ? (
              <span className="text-[13px] font-semibold text-muted">
                Pembanding gagal dimuat
              </span>
            ) : previousTotal > 0 ? (
              <span
                className={[
                  "text-[13px] font-semibold",
                  delta >= 0 ? "text-success" : "text-danger",
                ].join(" ")}
              >
                {delta >= 0 ? "+" : ""}
                {delta.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% dari periode lalu
              </span>
            ) : (
              <span className="text-[13px] font-semibold text-muted">
                Belum ada penjualan periode lalu
              </span>
            )}

            {!comparisonUnavailable && (
              <span className="text-[13px] text-muted">
                Periode lalu{" "}
                <span className="font-semibold tabular text-foreground">
                  {formatRupiah(previousTotal)}
                </span>
              </span>
            )}
          </div>

          {comparisonUnavailable ? (
            <p className="mt-0.5 text-[13px] leading-snug text-muted">
              Angka pembanding periode sebelumnya tidak berhasil dimuat; grafik hanya
              menampilkan periode ini.
            </p>
          ) : (
            <p className="mt-0.5 text-[13px] text-muted">
              Periode lalu: {comparisonLabel} ({comparisonDays} hari, tepat sebelum periode ini).
            </p>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-4 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-brand" aria-hidden />
              Periode ini
            </span>
            {!comparisonUnavailable && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-muted" aria-hidden />
                Periode lalu
              </span>
            )}
          </div>

          {activeMode === "weekly" && days > 31 && (
            <p className="mt-1 text-[13px] text-muted">
              Rentang {days} hari ditampilkan per minggu (7 hari) agar sumbu tetap terbaca.
            </p>
          )}
        </>
      )}

      {loading && series.length === 0 ? (
        <div className="grid min-h-52 flex-1 place-items-center py-8 text-center" role="status">
          <p className="text-[15px] font-medium text-muted">Memuat tren penjualan…</p>
        </div>
      ) : series.length === 0 ? (
        <div className="grid min-h-52 flex-1 place-items-center py-8 text-center">
          <div>
            <BarChart3 className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[15px] font-semibold">Belum ada data penjualan</p>
            <p className="mt-1 text-[13px] text-muted">
              Grafik akan muncul setelah ada transaksi pada periode ini.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-3 flex min-w-0 gap-2">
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
              <div ref={plotRef} className="relative h-[170px] sm:h-[200px]">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                  aria-hidden
                >
                  {[0, 25, 50, 75, 100].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      y1={y}
                      x2="100"
                      y2={y}
                      stroke="var(--line)"
                      strokeWidth="1"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                  <path
                    d={previousPath}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth="1.6"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    opacity="0.7"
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

                {/* Satu titik tidak membentuk garis; gambar sebagai batang agar tetap terlihat. */}
                {series.length === 1 && (
                  <div
                    className="pointer-events-none absolute inset-0 flex items-end justify-center gap-2"
                    aria-hidden
                  >
                    {!comparisonUnavailable && previousTotal > 0 && (
                      <span
                        className="w-10 bg-muted/50"
                        style={{ height: `${100 - (previousPoints[0]?.y ?? 100)}%` }}
                      />
                    )}
                    <span
                      className="w-10 bg-brand"
                      style={{ height: `${100 - currentPoints[0].y}%` }}
                    />
                  </div>
                )}

                {/* Area scrub: satu target sentuh selebar grafik, bukan titik kecil. */}
                <div
                  className="absolute inset-0 z-[1] cursor-crosshair touch-pan-y"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  onPointerLeave={handlePointerLeave}
                  aria-hidden
                />

                <div className="pointer-events-none absolute inset-0 flex">
                  {series.map((point, index) => {
                    const previousPoint = previousSeries[index];
                    return (
                      <button
                        key={`hit-${activeMode}-${point.fullLabel}-${index}`}
                        ref={(node) => {
                          pointRefs.current[index] = node;
                        }}
                        type="button"
                        tabIndex={index === activeTabIndex ? 0 : -1}
                        onFocus={() => {
                          setActiveIndex(index);
                          setFocusedIndex(index);
                        }}
                        onBlur={() => {
                          setActiveIndex(null);
                          setFocusedIndex(null);
                        }}
                        onKeyDown={(event) => handlePointKeyDown(event, index)}
                        aria-label={`${point.fullLabel}: ${formatRupiah(point.value)}${
                          !comparisonUnavailable && previousPoint
                            ? `; periode lalu ${comparisonLabel}: ${formatRupiah(previousPoint.value)}`
                            : ""
                        }`}
                        className="h-full min-w-0 flex-1 rounded-sm outline-none focus-visible:bg-brand/5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
                      />
                    );
                  })}
                </div>

                {activePoint && activePosition && (
                  <>
                    <span
                      className="pointer-events-none absolute inset-y-0 z-10 w-px bg-brand/25"
                      style={{ left: `${activePosition.x}%` }}
                    />
                    {focusedIndex === activeIndex && (
                      <span
                        className="pointer-events-none absolute z-10 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand"
                        style={{ left: `${activePosition.x}%`, top: `${activePosition.y}%` }}
                        aria-hidden
                      />
                    )}
                    <span
                      className="pointer-events-none absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand"
                      style={{ left: `${activePosition.x}%`, top: `${activePosition.y}%` }}
                    />
                    <div
                      className="pointer-events-none absolute z-20 min-w-36 rounded-[6px] border border-line bg-surface px-2.5 py-2 text-[12px] shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)]"
                      style={tooltipStyle}
                      role="tooltip"
                    >
                      <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">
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
                      {!comparisonUnavailable && activePrevious && (
                        <p className="mt-0.5 flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1 text-muted">
                            <span className="size-1.5 rounded-full bg-muted" />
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

              <div
                className="mt-2 grid"
                style={{ gridTemplateColumns: `repeat(${series.length}, 1fr)` }}
              >
                {series.map((point, index) => (
                  <span
                    key={`label-${activeMode}-${point.fullLabel}-${index}`}
                    className="truncate text-center text-[12px] text-muted"
                  >
                    {index % labelStep === 0 || index === series.length - 1 ? point.label : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-2.5 text-[13px] text-muted">
            <span>
              {activeMode === "daily"
                ? `${series.length} hari`
                : `${series.length} ${unitLabel} (${days} hari)`}
              {!comparisonUnavailable && (
                <>
                  {" "}
                  · periode lalu{" "}
                  <span className="tabular">{formatRupiah(previousTotal)}</span>
                </>
              )}
            </span>
            {comparisonUnavailable && <span>Pembanding tidak ditampilkan</span>}
          </div>
        </>
      )}
    </section>
  );
}

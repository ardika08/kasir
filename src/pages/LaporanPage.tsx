import { useEffect, useState } from "react";
import { Download, Loader2, RefreshCw, TriangleAlert, WifiOff } from "lucide-react";
import PeriodPicker from "../components/reports/PeriodPicker";
import TodaySummary from "../components/reports/TodaySummary";
import TopProducts from "../components/reports/TopProducts";
import TrendChart from "../components/reports/TrendChart";
import Toast from "../components/ui/Toast";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { useReportPeriod } from "../hooks/useReportPeriod";
import { useOnlineStatus } from "../lib/hooks";
import { createRange, type DateRange } from "../lib/date-range";
import {
  buildReportCsv,
  createReportFilename,
  downloadCsvFile,
} from "../lib/export-report";
import { formatDateTime } from "../lib/format";
import {
  describeReportError,
  downloadBlobFile,
  fetchReportCsv,
} from "../lib/reports-api";

type ExportToast = {
  tone: "success" | "warning" | "error";
  message: string;
};

const updatedTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatUpdatedTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "—";
  return updatedTimeFormatter.format(date).replace(":", ".");
}

export default function LaporanPage() {
  const online = useOnlineStatus();
  const { pendingTransactionCount } = useSyncQueue();
  const [range, setRange] = useState<DateRange>(() => createRange("today"));
  const report = useReportPeriod(range);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<ExportToast | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 5200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleExport = async () => {
    const data = report.data;
    if (exporting || !data) return;

    setExporting(true);
    setToast(null);

    const exportLocalCsv = () => {
      const filename = createReportFilename(range);
      const csv = buildReportCsv({
        range,
        generatedAt: new Date().toISOString(),
        data,
      });
      downloadCsvFile(filename, csv);
      return filename;
    };

    try {
      // Antrean lokal belum ada di CSV backend; pakai cadangan lokal agar angka file = layar.
      const mustUseLocal =
        !online || report.source !== "server" || data.localCount > 0;

      if (mustUseLocal) {
        const filename = exportLocalCsv();
        setToast({
          tone: "warning",
          message:
            data.localCount > 0
              ? `Laporan lokal diunduh (termasuk ${data.localCount} transaksi belum terkirim): ${filename}`
              : `Laporan dari data tersimpan diunduh: ${filename}`,
        });
        return;
      }

      try {
        const { filename, blob } = await fetchReportCsv(range);
        downloadBlobFile(filename, blob);
        setToast({ tone: "success", message: `Laporan diunduh: ${filename}` });
      } catch (error) {
        const info = describeReportError(error);
        if (info.kind === "offline" || info.kind === "unreachable") {
          const filename = exportLocalCsv();
          setToast({
            tone: "warning",
            message: `Server belum bisa dihubungi; laporan diunduh dari data di layar: ${filename}`,
          });
        } else {
          setToast({ tone: "error", message: `Ekspor gagal: ${info.message}` });
        }
      }
    } catch (error) {
      const info = describeReportError(error);
      setToast({ tone: "error", message: `Ekspor gagal: ${info.message}` });
    } finally {
      setExporting(false);
    }
  };

  const error = report.error;
  const hasReportData = report.data !== null;
  const showLoadingPanel = report.loading && !hasReportData;
  const showErrorPanel = !report.loading && error !== null && !hasReportData;
  const showStaleBanner = error !== null && hasReportData;
  const data = report.data;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Laporan</h1>
          <p className="mt-1 max-w-md text-[14px] text-muted">
            Kondisi penjualan toko dalam sekali lihat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report.savedAt && (
            <span
              className="text-[13px] text-muted"
              title={formatDateTime(report.savedAt)}
            >
              {report.loading ? "Memperbarui…" : `Diperbarui ${formatUpdatedTime(report.savedAt)}`}
            </span>
          )}

          <button
            type="button"
            onClick={report.refresh}
            disabled={report.loading}
            aria-label="Muat ulang laporan"
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              className={`size-4 ${report.loading ? "animate-spin" : ""}`}
              aria-hidden
            />
            Muat ulang
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || !hasReportData}
            aria-label={exporting ? "Menyiapkan laporan…" : "Ekspor laporan"}
            aria-busy={exporting}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-45"
          >
            {exporting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Download className="size-4" strokeWidth={2.2} aria-hidden />
            )}
            <span>{exporting ? "Menyiapkan…" : "Ekspor"}</span>
          </button>
        </div>
      </div>

      {showStaleBanner && error && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[6px] border border-warning/55 bg-warning-soft px-3.5 py-3"
        >
          {error.kind === "server" ? (
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
          ) : (
            <WifiOff className="mt-0.5 size-4 shrink-0 text-warning" />
          )}
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-warning">
              {error.kind === "offline" ? "Mode offline" : error.title}
            </p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-warning">
              {error.message} Menampilkan laporan tersimpan.
              {pendingTransactionCount > 0
                ? ` ${pendingTransactionCount} transaksi belum terkirim dan sudah dihitung di angka laporan.`
                : ""}
            </p>
            <button
              type="button"
              onClick={report.refresh}
              className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-warning/40 bg-surface px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Coba lagi
            </button>
          </div>
        </div>
      )}

      {!error && pendingTransactionCount > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[6px] border border-warning/40 bg-warning-soft px-3.5 py-3 text-warning"
        >
          <RefreshCw className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-[13px] leading-relaxed">
            {pendingTransactionCount} transaksi belum terkirim ke server. Transaksi yang masuk
            periode ini sudah dihitung dan akan menyatu otomatis setelah sinkronisasi.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-5">
        <PeriodPicker value={range} onChange={setRange} />

        <TodaySummary
          range={range}
          summary={data?.summary ?? null}
          loading={report.loading}
          hasError={error !== null && !data}
        />

        {showLoadingPanel ? (
          <div
            role="status"
            className="flex min-h-52 flex-col items-center justify-center gap-2 border-t border-line py-10 text-center"
          >
            <Loader2 className="size-5 animate-spin text-muted" aria-hidden />
            <p className="text-[15px] font-medium text-muted">Memuat laporan…</p>
          </div>
        ) : showErrorPanel && error ? (
          <div className="border-t border-line px-4 py-12 text-center" role="alert">
            <p className="text-[16px] font-semibold">{error.title}</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {error.message}
            </p>
            <button
              type="button"
              onClick={report.refresh}
              className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <RefreshCw className="size-4" aria-hidden />
              Coba lagi
            </button>
          </div>
        ) : data ? (
          <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] xl:gap-10">
            <TrendChart
              range={range}
              dailySeries={data.dailySeries}
              weeklySeries={data.weeklySeries}
              monthlySeries={data.monthlySeries}
              previousDailySeries={data.previousDailySeries}
              previousWeeklySeries={data.previousWeeklySeries}
              previousMonthlySeries={data.previousMonthlySeries}
              comparisonUnavailable={data.comparisonUnavailable}
              loading={report.loading}
            />
            <TopProducts
              range={range}
              products={data.topProducts}
              totalCount={data.topProductsTotalCount}
              netSalesTotal={data.topProductsNetSales}
              loading={report.loading}
            />
          </div>
        ) : null}
      </div>

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}

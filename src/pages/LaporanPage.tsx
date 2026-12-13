import { useEffect, useState } from "react";
import { Download, Loader2, WifiOff } from "lucide-react";
import PeriodPicker from "../components/reports/PeriodPicker";
import TodaySummary from "../components/reports/TodaySummary";
import TopProducts from "../components/reports/TopProducts";
import TrendChart from "../components/reports/TrendChart";
import Toast from "../components/ui/Toast";
import { dailyTrend, monthlyTrend, topProducts } from "../data/reports";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { useTodaySummary } from "../hooks/useTodaySummary";
import { useOnlineStatus } from "../lib/hooks";
import { createRange, type DateRange } from "../lib/date-range";
import {
  buildReportCsv,
  createReportFilename,
  downloadCsvFile,
} from "../lib/export-report";
import { formatDateTime } from "../lib/format";

type ExportToast = {
  tone: "success" | "error";
  message: string;
};

export default function LaporanPage() {
  const summary = useTodaySummary();
  const online = useOnlineStatus();
  const { pendingCount } = useSyncQueue();
  const [range, setRange] = useState<DateRange>(() => createRange("today"));
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<ExportToast | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleExport = async () => {
    setExporting(true);
    setToast(null);

    try {
      await new Promise((resolve) => window.setTimeout(resolve, 300));

      const filename = createReportFilename(range);
      const csv = buildReportCsv({
        range,
        generatedAt: formatDateTime(new Date().toISOString()),
        summary: {
          transactions: summary.transactions,
          revenue: summary.revenue,
          cashIn: summary.cashIn,
          transactionsDelta: summary.transactionsDelta,
          revenueDelta: summary.revenueDelta,
          cashInDelta: summary.cashInDelta,
        },
        daily: dailyTrend,
        monthly: monthlyTrend,
        products: topProducts,
      });

      downloadCsvFile(filename, csv);
      setToast({ tone: "success", message: `Laporan diunduh: ${filename}` });
    } catch {
      setToast({
        tone: "error",
        message: "Ekspor gagal. Periksa penyimpanan perangkat lalu coba lagi.",
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight md:text-[28px]">Laporan</h1>
          <p className="mt-0.5 text-[13px] text-muted md:text-[14px]">
            Kondisi penjualan toko dalam sekali lihat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker value={range} onChange={setRange} />
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[13px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-70 disabled:shadow-none"
          >
            {exporting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" strokeWidth={2.2} />
            )}
            <span className="hidden sm:inline">{exporting ? "Menyiapkan…" : "Ekspor"}</span>
          </button>
        </div>
      </div>

      {!online && (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-[13px] font-semibold text-warning">Mode offline</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-warning/90">
              Laporan tetap tampil lengkap dari data di perangkat
              {pendingCount > 0
                ? ` · ${pendingCount} transaksi menunggu sinkronisasi.`
                : "."}
            </p>
          </div>
        </div>
      )}

      <TodaySummary summary={summary} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <TrendChart range={range} />
        <TopProducts range={range} />
      </div>

      <p className="text-center text-[12.5px] text-muted">
        Angka pada halaman ini memakai data tiruan dan tidak dihitung sebagai omzet nyata.
      </p>

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}

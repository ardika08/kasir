import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CheckCircle2, Info, RotateCcw, TriangleAlert } from "lucide-react";

export type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastProps = {
  message: string | null;
  tone?: "success" | "warning" | "neutral" | "error";
  action?: ToastAction;
  /**
   * "default" = tengah viewport; "column" = tengah kolom konten kiri untuk
   * halaman yang memakai panel kanan (mis. Kasir), supaya toast tidak menutupi
   * panel Pesanan di ≥lg. Di layar lain perilaku tetap sama dengan "default".
   */
  position?: "default" | "column";
  /** F1: bekukan aksi (mis. Urungkan) selama dialog modal terbuka. */
  actionDisabled?: boolean;
  /**
   * F20: lama toast beraksi tampil (ms). Bila diisi bersama onExpire, Toast
   * sendiri yang menghitung mundur: berhenti selama disorot, difokus, atau
   * ditekan, dan menampilkan garis sisa waktu.
   */
  duration?: number;
  onExpire?: () => void;
};

/** Hitung mundur yang bisa dijeda; mulai ulang setiap kali pesan/aksi berganti. */
function useToastCountdown(active: boolean, duration: number, paused: boolean, resetKey: unknown, onExpire?: () => void) {
  const remainingRef = useRef(duration);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    remainingRef.current = duration;
    setRunId((id) => id + 1);
  }, [resetKey, duration]);

  useEffect(() => {
    if (!active || paused) return;
    const startedAt = performance.now();
    const timer = window.setTimeout(() => onExpireRef.current?.(), remainingRef.current);
    return () => {
      window.clearTimeout(timer);
      remainingRef.current = Math.max(0, remainingRef.current - (performance.now() - startedAt));
    };
  }, [active, paused, runId]);

  return runId;
}

export default function Toast({
  message,
  tone = "success",
  action,
  position = "default",
  actionDisabled = false,
  duration,
  onExpire,
}: ToastProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const countdown = Boolean(message && action && duration && onExpire);
  const paused = hovered || focused || pressed;
  const runId = useToastCountdown(countdown, duration ?? 0, paused, action ?? message, onExpire);

  // Toast baru: status sorot/fokus lama tidak boleh menjeda hitungan berikutnya.
  useEffect(() => {
    if (!message) {
      setHovered(false);
      setFocused(false);
      setPressed(false);
    }
  }, [message]);

  const Icon = tone === "success" ? CheckCircle2 : tone === "neutral" ? Info : TriangleAlert;
  // Geser pusat toast ke kiri sebesar (lebar panel + gap − lebar sidebar) / 2.
  // --sidebar-w diukur Sidebar dari lebar aslinya (76px ciut / 228px penuh);
  // panel = 360px (lg) / 400px (xl); gap = 20px. Offset = -190px + sidebar/2
  // (lg) atau -210px + sidebar/2 (xl); fallback 76px = perilaku lama.
  const columnShift =
    "left-1/2 -translate-x-1/2 lg:translate-x-[calc(-50%_-_190px_+_var(--sidebar-w,76px)_/_2)] xl:translate-x-[calc(-50%_-_210px_+_var(--sidebar-w,76px)_/_2)] " +
    // Batasi lebar toast ke lebar kolom produk agar pesan panjang tidak masuk ke panel.
    "lg:max-w-[min(32rem,calc(100vw_-_var(--sidebar-w,76px)_-_48px_-_360px_-_20px))] xl:max-w-[min(32rem,calc(100vw_-_var(--sidebar-w,76px)_-_48px_-_400px_-_20px))]";

  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {tone === "success" || tone === "neutral" ? message : null}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {tone === "warning" || tone === "error" ? message : null}
      </div>
      {message && <div
      onMouseEnter={countdown ? () => setHovered(true) : undefined}
      onMouseLeave={countdown ? () => setHovered(false) : undefined}
      onFocus={countdown ? () => setFocused(true) : undefined}
      onBlur={countdown ? (event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      } : undefined}
      // Sentuhan tidak punya hover: jeda sejak jari menekan supaya ketukan yang
      // terlambat tidak jatuh tepat saat toast menghilang.
      onPointerDown={countdown ? () => setPressed(true) : undefined}
      onPointerUp={countdown ? () => window.setTimeout(() => setPressed(false), 300) : undefined}
      onPointerCancel={countdown ? () => setPressed(false) : undefined}
      className={`print-hide fixed bottom-[calc(148px+env(safe-area-inset-bottom))] z-[45] flex w-max overflow-hidden max-w-[min(32rem,calc(100vw-2rem))] items-center gap-2.5 rounded-[6px] bg-foreground px-4 py-2.5 text-[15px] font-semibold text-background shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] md:bottom-[100px] lg:bottom-6 ${position === "column" ? columnShift : "left-1/2 -translate-x-1/2"}`}
    >
      <Icon
        aria-hidden
        className={["size-[18px] shrink-0", tone === "success" ? "opacity-80" : "opacity-100"].join(" ")}
      />
      <span className="min-w-0">{tone === "warning" ? "Peringatan: " : tone === "error" ? "Gagal: " : ""}{message}</span>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          disabled={actionDisabled}
          className="-my-1.5 ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[6px] bg-background/15 px-3 text-[14px] font-semibold text-background transition-colors hover:bg-background/25 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-background/15"
          aria-label={action.label}
        >
          <RotateCcw className="size-4" />
          {action.label}
        </button>
      )}
      {countdown && (
        <span
          key={runId}
          aria-hidden
          data-paused={paused ? "true" : "false"}
          style={{ "--toast-duration": `${duration}ms` } as CSSProperties}
          className="toast-countdown pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-background/45"
        />
      )}
    </div>}
    </>
  );
}

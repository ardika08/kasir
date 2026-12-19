import { CheckCircle2, Info, RotateCcw, TriangleAlert } from "lucide-react";

export type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastProps = {
  message: string | null;
  tone?: "success" | "warning" | "neutral" | "error";
  action?: ToastAction;
};

export default function Toast({ message, tone = "success", action }: ToastProps) {
  const Icon = tone === "success" ? CheckCircle2 : tone === "neutral" ? Info : TriangleAlert;

  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {tone === "success" || tone === "neutral" ? message : null}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {tone === "warning" || tone === "error" ? message : null}
      </div>
      {message && <div
      className="print-hide fixed bottom-[calc(148px+env(safe-area-inset-bottom))] left-1/2 z-[60] flex w-max max-w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-2.5 rounded-[6px] bg-foreground px-4 py-2.5 text-[15px] font-semibold text-background shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] md:bottom-[100px] lg:bottom-6"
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
          className="-my-1.5 ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[6px] bg-background/15 px-3 text-[14px] font-semibold text-background transition-colors hover:bg-background/25"
          aria-label={action.label}
        >
          <RotateCcw className="size-4" />
          {action.label}
        </button>
      )}
    </div>}
    </>
  );
}

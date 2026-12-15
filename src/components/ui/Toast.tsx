import { CheckCircle2, RotateCcw, TriangleAlert } from "lucide-react";

export type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastProps = {
  message: string;
  tone?: "success" | "error";
  action?: ToastAction;
};

export default function Toast({ message, tone = "success", action }: ToastProps) {
  const Icon = tone === "error" ? TriangleAlert : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className="print-hide fixed bottom-20 left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-[12.5px] font-semibold text-white shadow-xl shadow-black/20 md:bottom-6"
    >
      <Icon
        className={[
          "size-4 shrink-0",
          tone === "error" ? "text-amber-400" : "text-emerald-400",
        ].join(" ")}
      />
      <span className="truncate">{message}</span>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="-my-1.5 ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-white/10 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/20"
          aria-label={action.label}
        >
          <RotateCcw className="size-3" />
          {action.label}
        </button>
      )}
    </div>
  );
}

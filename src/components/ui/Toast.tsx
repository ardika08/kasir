import { CheckCircle2, TriangleAlert } from "lucide-react";

type ToastProps = {
  message: string;
  tone?: "success" | "error";
};

export default function Toast({ message, tone = "success" }: ToastProps) {
  const Icon = tone === "error" ? TriangleAlert : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className="print-hide fixed bottom-20 left-1/2 z-[60] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-[12.5px] font-semibold text-white shadow-xl shadow-black/20 md:bottom-6"
    >
      <Icon
        className={[
          "size-4 shrink-0",
          tone === "error" ? "text-amber-400" : "text-emerald-400",
        ].join(" ")}
      />
      <span className="truncate">{message}</span>
    </div>
  );
}

import { useEffect, type ReactNode } from "react";
import { TriangleAlert, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";

type ChoiceOption = {
  label: string;
  onClick: () => void;
  variant?: "default" | "danger";
};

type ConfirmDialogProps =
  | {
      title: string;
      message: string;
      choices: ChoiceOption[];
      onClose: () => void;
      icon?: ReactNode;
    }
  | {
      title: string;
      message: string;
      confirmLabel?: string;
      onConfirm: () => void;
      onClose: () => void;
      icon?: never;
    };

export default function ConfirmDialog(props: ConfirmDialogProps) {
  const { title, message, onClose } = props;
  const icon = "icon" in props ? props.icon : undefined;
  const dialogRef = useFocusTrap<HTMLDivElement>();

  // Backward-compat: choices array (new API)
  const choices: ChoiceOption[] =
    "choices" in props
      ? props.choices
      : [
          {
            label: props.confirmLabel ?? "Hapus",
            onClick: props.onConfirm,
            variant: "danger" as const,
          },
        ];

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-danger-soft text-danger">
              {icon ?? <TriangleAlert className="size-5" />}
            </span>
            <h2 id="confirm-title" className="text-[14px] font-semibold">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup konfirmasi"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="px-4 py-4 text-[12px] leading-relaxed text-muted">{message}</p>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-line px-3.5 text-[11px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            Batal
          </button>
          {choices.map((choice, index) => (
            <button
              key={`${choice.label}-${index}`}
              type="button"
              onClick={choice.onClick}
              className={
                choice.variant === "danger"
                  ? "inline-flex h-9 items-center gap-1.5 rounded-lg bg-danger px-3.5 text-[11px] font-semibold text-white shadow-sm shadow-danger/20 transition-colors hover:bg-danger/90"
                  : "inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[11px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
              }
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

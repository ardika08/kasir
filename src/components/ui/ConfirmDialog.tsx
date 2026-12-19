import { useEffect, useRef, type ReactNode } from "react";
import { Info, X } from "lucide-react";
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
  const safeChoiceRef = useRef<HTMLButtonElement>(null);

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
    window.setTimeout(() => safeChoiceRef.current?.focus(), 0);
  }, []);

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
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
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
        className="w-full max-w-sm overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            {(icon ?? <Info className="size-5 text-muted" />) && (
              <span className="text-muted">{icon ?? <Info className="size-5" />}</span>
            )}
            <h2 id="confirm-title" className="text-[18px] font-bold leading-tight">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup konfirmasi"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="px-4 py-4 text-[15px] leading-relaxed text-foreground">{message}</p>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            ref={choices.some((choice) => choice.variant !== "danger") ? undefined : safeChoiceRef}
            type="button"
            onClick={onClose}
            className="h-11 rounded-[6px] border border-line px-3.5 text-[14px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            Batal
          </button>
          {choices.map((choice, index) => (
            <button
              key={`${choice.label}-${index}`}
              ref={choice.variant !== "danger" && !choices.slice(0, index).some((item) => item.variant !== "danger") ? safeChoiceRef : undefined}
              type="button"
              onClick={choice.onClick}
              className={
                choice.variant === "danger"
                  ? choices.some((item) => item.variant !== "danger")
                    ? "mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-danger px-3.5 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft"
                    : "inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-danger px-3.5 text-[14px] font-semibold text-white transition-colors hover:bg-danger/90"
                  : "inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-3.5 text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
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

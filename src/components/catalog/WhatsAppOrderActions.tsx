import { Check, Copy, MessageCircle, Share2, TriangleAlert } from "lucide-react";
import { useWhatsAppOrder } from "../../hooks/useWhatsAppOrder";
import type { WhatsAppOrderInput } from "../../lib/whatsapp-message";

type WhatsAppOrderActionsProps = {
  phone: string | null | undefined;
  input: WhatsAppOrderInput;
};

export default function WhatsAppOrderActions({
  phone,
  input,
}: WhatsAppOrderActionsProps) {
  const { parts, feedback, openWhatsApp, copyMessages, shareMessages } =
    useWhatsAppOrder(phone, input);

  const canShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div>
      <button
        type="button"
        onClick={openWhatsApp}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
      >
        <MessageCircle className="size-4" />
        Pesan via WhatsApp
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copyMessages}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[11px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          <Copy className="size-3.5" />
          Salin pesan
        </button>

        {canShare && (
          <button
            type="button"
            onClick={shareMessages}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[11px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <Share2 className="size-3.5" />
            Bagikan
          </button>
        )}

        {parts.length > 1 && (
          <span className="text-[10.5px] text-muted">
            Pesan dipecah menjadi {parts.length} bagian.
          </span>
        )}
      </div>

      {feedback === "copied" && (
        <p className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-medium text-success">
          <Check className="size-3" />
          Teks pesanan disalin.
        </p>
      )}

      {feedback === "shared" && (
        <p className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-medium text-success">
          <Check className="size-3" />
          Pesanan dibagikan.
        </p>
      )}

      {feedback === "error" && (
        <p className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-medium text-danger">
          <TriangleAlert className="size-3" />
          Pesan gagal disalin. Coba lagi.
        </p>
      )}
    </div>
  );
}

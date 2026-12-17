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
        className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[16px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
      >
        <MessageCircle className="size-[18px]" strokeWidth={2.2} />
        Pesan via WhatsApp
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copyMessages}
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
        >
          <Copy className="size-4" />
          Salin pesan
        </button>

        {canShare && (
          <button
            type="button"
            onClick={shareMessages}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <Share2 className="size-4" />
            Bagikan
          </button>
        )}

        {parts.length > 1 && (
          <span className="text-[13px] text-muted">
            Pesan dipecah menjadi {parts.length} bagian.
          </span>
        )}
      </div>

      {feedback === "copied" && (
        <p className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-success">
          <Check className="size-3.5" />
          Teks pesanan disalin.
        </p>
      )}

      {feedback === "shared" && (
        <p className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-success">
          <Check className="size-3.5" />
          Pesanan dibagikan.
        </p>
      )}

      {feedback === "error" && (
        <p className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-danger">
          <TriangleAlert className="size-3.5" />
          Pesan gagal disalin. Coba lagi.
        </p>
      )}
    </div>
  );
}

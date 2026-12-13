import { useMemo, useState } from "react";
import { copyToClipboard } from "../lib/clipboard";
import {
  buildWhatsAppOrderParts,
  buildWhatsAppOrderUrl,
  shareOrCopyMessages,
  type WhatsAppOrderInput,
} from "../lib/whatsapp-message";

export type WhatsAppFeedback = "idle" | "shared" | "copied" | "error";

export function useWhatsAppOrder(
  phone: string | null | undefined,
  input: WhatsAppOrderInput,
) {
  const parts = useMemo(
    () => buildWhatsAppOrderParts(input, phone),
    [input, phone],
  );
  const urls = useMemo(
    () => parts.map((message) => buildWhatsAppOrderUrl(phone, message)),
    [parts, phone],
  );

  const [feedback, setFeedback] = useState<WhatsAppFeedback>("idle");

  const openWhatsApp = () => {
    urls.forEach((url, index) => {
      if (index === 0) {
        window.open(url, "_blank", "noopener,noreferrer");
        return;
      }

      window.setTimeout(() => {
        window.open(url, "_blank", "noopener,noreferrer");
      }, index * 250);
    });
  };

  const copyMessages = async () => {
    try {
      await copyToClipboard(parts.join("\n\n"));
      setFeedback("copied");
    } catch {
      setFeedback("error");
    }
  };

  const shareMessages = async () => {
    try {
      const result = await shareOrCopyMessages(parts);
      setFeedback(result);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback("error");
    }
  };

  return {
    parts,
    urls,
    feedback,
    openWhatsApp,
    copyMessages,
    shareMessages,
    resetFeedback: () => setFeedback("idle"),
  };
}

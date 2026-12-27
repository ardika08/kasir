import { copyToClipboard } from "./clipboard";
import { formatDateTime, formatRupiah } from "./format";

export type WhatsAppOrderItem = {
  name: string;
  qty: number;
  subtotal: number;
  /** Pilihan (topping) satu baris, format server: "Less Sugar, Extra Shot (Rp5.000)". */
  modifiersLabel?: string;
};

/** Baris item WA, sama dengan `OrderWhatsAppMessageService` (baris pilihan "   + …"). */
function itemMessageLines(item: WhatsAppOrderItem): string[] {
  const lines = [`- ${item.name} x${item.qty} — ${formatRupiah(item.subtotal)}`];
  if (item.modifiersLabel?.trim()) lines.push(`   + ${item.modifiersLabel.trim()}`);
  return lines;
}

export type WhatsAppOrderInput = {
  storeName: string;
  createdAt: string;
  buyerName: string;
  buyerPhone?: string | null;
  items: WhatsAppOrderItem[];
  total: number;
  notes?: string | null;
  delivery?: {
    enabled: boolean;
    address?: string | null;
  };
  catalog?: {
    active: boolean;
    url?: string | null;
  };
  titleEmoji?: string;
};

export function buildWhatsAppOrderMessage(input: WhatsAppOrderInput): string {
  const blocks: string[][] = [];

  const title = [`*${input.storeName}*${input.titleEmoji ? ` ${input.titleEmoji}` : ""}`];
  blocks.push(title);

  blocks.push([`Pesanan Baru · ${formatDateTime(input.createdAt)}`]);
  const buyerBlock = [input.buyerName];
  if (input.buyerPhone?.trim()) {
    buyerBlock.push(`WhatsApp: ${input.buyerPhone.trim()}`);
  }
  blocks.push(buyerBlock);

  const itemLines = input.items.flatMap(itemMessageLines);
  itemLines.push(`*Total: ${formatRupiah(input.total)}*`);
  blocks.push(itemLines);

  if (input.notes?.trim()) {
    blocks.push([`Catatan: ${input.notes.trim()}`]);
  }

  if (input.delivery?.enabled) {
    const address = input.delivery.address?.trim();
    blocks.push([address ? `Alamat: ${address}` : "Ambil sendiri di toko"]);
  }

  if (input.catalog?.active && input.catalog.url) {
    blocks.push([`Dibuat dengan KasirFlow · ${input.catalog.url}`]);
  } else {
    blocks.push(["Dibuat dengan KasirFlow"]);
  }

  return blocks.map((block) => block.join("\n")).join("\n\n");
}

export function buildWhatsAppOrderUrl(
  phone: string | null | undefined,
  message: string,
): string {
  let digits = (phone ?? "").replace(/\D/g, "");

  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }

  const base = digits === "" ? "https://wa.me/" : `https://wa.me/${digits}`;

  return `${base}?text=${encodeURIComponent(message)}`;
}

export const WHATSAPP_URL_SAFE_LIMIT = 1900;

function renderOrderPart(
  input: WhatsAppOrderInput,
  items: WhatsAppOrderItem[],
  index: number,
  totalParts: number,
  isFinal: boolean,
): string {
  const marker = totalParts > 1 ? ` (${index}/${totalParts})` : "";
  const emoji = index === 1 && input.titleEmoji ? ` ${input.titleEmoji}` : "";
  const blocks: string[][] = [
    [`*${input.storeName}*${emoji}${marker}`],
    [`Pesanan Baru · ${formatDateTime(input.createdAt)}`],
    input.buyerPhone?.trim()
      ? [input.buyerName, `WhatsApp: ${input.buyerPhone.trim()}`]
      : [input.buyerName],
  ];

  const itemLines = items.flatMap(itemMessageLines);

  if (isFinal) {
    itemLines.push(`*Total: ${formatRupiah(input.total)}*`);
  }

  blocks.push(itemLines);

  if (isFinal) {
    if (input.notes?.trim()) {
      blocks.push([`Catatan: ${input.notes.trim()}`]);
    }

    if (input.delivery?.enabled) {
      const address = input.delivery.address?.trim();
      blocks.push([address ? `Alamat: ${address}` : "Ambil sendiri di toko"]);
    }

    if (input.catalog?.active && input.catalog.url) {
      blocks.push([`Dibuat dengan KasirFlow · ${input.catalog.url}`]);
    } else {
      blocks.push(["Dibuat dengan KasirFlow"]);
    }
  }

  return blocks.map((block) => block.join("\n")).join("\n\n");
}

export function buildWhatsAppOrderParts(
  input: WhatsAppOrderInput,
  phone?: string | null,
): string[] {
  const fullMessage = buildWhatsAppOrderMessage(input);

  if (
    input.items.length === 0 ||
    buildWhatsAppOrderUrl(phone, fullMessage).length <= WHATSAPP_URL_SAFE_LIMIT
  ) {
    return [fullMessage];
  }

  const chunks: WhatsAppOrderItem[][] = [];
  let current: WhatsAppOrderItem[] = [];

  for (const item of input.items) {
    const candidate = [...current, item];
    const conservativePart = renderOrderPart(
      input,
      candidate,
      1,
      99,
      true,
    );
    const tooLong =
      buildWhatsAppOrderUrl(phone, conservativePart).length > WHATSAPP_URL_SAFE_LIMIT;

    if (tooLong && current.length > 0) {
      chunks.push(current);
      current = [item];
    } else {
      current = candidate;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks.map((items, index) =>
    renderOrderPart(
      input,
      items,
      index + 1,
      chunks.length,
      index === chunks.length - 1,
    ),
  );
}

export function buildWhatsAppOrderUrls(
  phone: string | null | undefined,
  input: WhatsAppOrderInput,
): string[] {
  return buildWhatsAppOrderParts(input, phone).map((message) =>
    buildWhatsAppOrderUrl(phone, message),
  );
}

export async function shareOrCopyMessages(
  parts: string[],
): Promise<"shared" | "copied"> {
  const text = parts.join("\n\n");

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }
    }
  }

  await copyToClipboard(text);
  return "copied";
}

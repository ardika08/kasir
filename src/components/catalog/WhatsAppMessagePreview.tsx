import { Info, MessageSquareText } from "lucide-react";
import { formatDateTime, formatRupiah } from "../../lib/format";
import type { WhatsAppOrderItem } from "../../lib/whatsapp-message";

type WhatsAppMessagePreviewProps = {
  storeName: string;
  buyerName: string;
  buyerPhone: string;
  items: WhatsAppOrderItem[];
  total: number;
  notes: string;
  createdAt: string;
  destinationPhone: string;
  partsCount: number;
};

/** Pratinjau pesan WhatsApp sebagai blok teks berbingkai — bukan kostum gelembung chat. */
export default function WhatsAppMessagePreview({
  storeName,
  buyerName,
  buyerPhone,
  items,
  total,
  notes,
  createdAt,
  destinationPhone,
  partsCount,
}: WhatsAppMessagePreviewProps) {
  return (
    <section
      aria-label="Pratinjau pesan WhatsApp"
      className="overflow-hidden rounded-[8px] border border-line bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquareText className="size-4 text-muted" aria-hidden />
          <div>
            <h2 className="text-[14px] font-semibold">Pratinjau Pesan WhatsApp</h2>
            <p className="text-[13px] text-muted">
              Dikirim ke {destinationPhone} setelah pesanan dikonfirmasi.
            </p>
          </div>
        </div>

        {partsCount > 1 && (
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-warning">
            <Info className="size-3.5" />
            {partsCount} bagian
          </span>
        )}
      </div>

      <div className="bg-surface px-4 py-4 sm:px-5">
        <p className="text-[15px] font-bold">{storeName}</p>
        <p className="mt-0.5 text-[13px] text-muted">
          Pesanan Baru · {formatDateTime(createdAt)}
        </p>

        <div className="mt-3 border-y border-line py-2.5">
          <p className="text-[14px] font-semibold">{buyerName.trim() || "Nama pembeli"}</p>
          <p className="text-[13px] text-muted">
            {buyerPhone.trim() ? `WhatsApp: ${buyerPhone.trim()}` : "WhatsApp: —"}
          </p>
        </div>

        <ul className="mt-2.5 space-y-1.5">
          {items.map((item, index) => (
            <li
              key={`${item.name}-${index}`}
              className="flex items-start justify-between gap-3 text-[13px] leading-snug"
            >
              <span className="min-w-0">
                - {item.name}{" "}
                <span className="text-muted">x{item.qty}</span>
                {item.modifiersLabel && (
                  <span className="block pl-3 text-muted">+ {item.modifiersLabel}</span>
                )}
              </span>
              <span className="shrink-0 font-semibold tabular">
                {formatRupiah(item.subtotal)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3 flex items-center justify-between border-t border-line pt-2">
          <span className="text-[14px] font-semibold">Total</span>
          <span className="garis-dua text-[22px] font-bold leading-none tabular">
            {formatRupiah(total)}
          </span>
        </div>

        {notes.trim() && (
          <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
            Catatan: {notes.trim()}
          </p>
        )}

        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          {partsCount > 1
            ? "Pesan terlalu panjang, jadi dipecah otomatis tanpa memotong nama barang."
            : "Pesan dikirim lewat aplikasi WhatsApp milik pembeli."}
        </p>
      </div>
    </section>
  );
}

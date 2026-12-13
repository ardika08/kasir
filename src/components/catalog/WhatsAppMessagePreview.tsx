import { CheckCheck, Info, MessageCircle } from "lucide-react";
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
      className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-success-soft text-success">
            <MessageCircle className="size-4" />
          </span>
          <div>
            <h2 className="text-[13px] font-semibold">Pratinjau Pesan WhatsApp</h2>
            <p className="text-[10.5px] text-muted">
              Dikirim ke {destinationPhone} setelah pesanan dikonfirmasi.
            </p>
          </div>
        </div>

        {partsCount > 1 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-warning-soft px-2 py-1 text-[10px] font-semibold text-warning">
            <Info className="size-3" />
            {partsCount} bagian
          </span>
        )}
      </div>

      <div className="bg-[#efeae2] px-3 py-4 dark:bg-[#0b141a] sm:px-4">
        <div className="ml-auto max-w-md rounded-xl rounded-tr-sm bg-[#dcf8c6] px-3 py-2.5 text-slate-900 shadow-sm dark:bg-[#0b3d33] dark:text-emerald-50">
          <p className="text-[12.5px] font-bold">{storeName}</p>
          <p className="mt-0.5 text-[10px] text-slate-600 dark:text-emerald-200/70">
            Pesanan Baru · {formatDateTime(createdAt)}
          </p>

          <p className="mt-2 text-[11.5px] font-medium">
            {buyerName.trim() || "Nama pembeli"}
          </p>
          <p className="text-[10.5px] text-slate-600 dark:text-emerald-200/70">
            {buyerPhone.trim() ? `WhatsApp: ${buyerPhone.trim()}` : "WhatsApp: —"}
          </p>

          <ul className="mt-2 space-y-1">
            {items.map((item, index) => (
              <li
                key={`${item.name}-${index}`}
                className="flex items-start justify-between gap-3 text-[11px] leading-snug"
              >
                <span className="min-w-0">
                  - {item.name} <span className="text-slate-600 dark:text-emerald-200/70">x{item.qty}</span>
                </span>
                <span className="shrink-0 tabular">{formatRupiah(item.subtotal)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-2 flex items-center justify-between border-t border-black/10 pt-1.5 text-[11.5px] font-bold dark:border-emerald-100/15">
            <span>Total</span>
            <span className="tabular">{formatRupiah(total)}</span>
          </div>

          {notes.trim() && (
            <p className="mt-2 text-[10.5px] leading-relaxed text-slate-700 dark:text-emerald-100/80">
              Catatan: {notes.trim()}
            </p>
          )}

          <div className="mt-1.5 flex items-center justify-end gap-1 text-[9.5px] text-slate-600 dark:text-emerald-200/60">
            <span>Pesan pesanan</span>
            <CheckCheck className="size-3 text-sky-600 dark:text-sky-400" />
          </div>
        </div>

        <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-600 dark:text-emerald-100/50">
          {partsCount > 1
            ? "Pesan terlalu panjang, jadi dipecah otomatis tanpa memotong nama barang."
            : "Pesan dikirim lewat aplikasi WhatsApp milik pembeli."}
        </p>
      </div>
    </section>
  );
}

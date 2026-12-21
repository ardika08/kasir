type ReceiptWatermarkProps = {
  hidden?: boolean;
  brand?: string;
  tagline?: string;
};

/**
 * Footer branding KasirPro untuk struk versi gratis.
 * Monokrom agar tetap terbaca pada printer thermal 58mm/80mm.
 */
export default function ReceiptWatermark({
  hidden = false,
  brand = "KasirPro",
  tagline = "Lebih dari Sekadar Kasir.",
}: ReceiptWatermarkProps) {
  if (hidden) return null;

  return (
    <div
      data-receipt-watermark
      className="mt-3 border-t border-dashed border-black/40 pt-2 text-center"
    >
      <p className="text-[12px] font-semibold tracking-wide text-slate-600">{brand}</p>
      <p className="mt-0.5 text-[12px] text-slate-500">{tagline}</p>
    </div>
  );
}

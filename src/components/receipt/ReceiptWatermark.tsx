type ReceiptWatermarkProps = {
  hidden?: boolean;
};

/**
 * Footer branding KasirPro untuk struk versi gratis.
 * Monokrom agar tetap terbaca pada printer thermal 58mm/80mm.
 */
export default function ReceiptWatermark({ hidden = false }: ReceiptWatermarkProps) {
  if (hidden) return null;

  return (
    <div
      data-receipt-watermark
      className="mt-3 border-t border-dashed border-black/40 pt-2 text-center"
    >
      <p className="text-[12px] font-semibold tracking-wide text-slate-600">KasirPro</p>
      <p className="mt-0.5 text-[12px] text-slate-500">Lebih dari Sekadar Kasir.</p>
    </div>
  );
}

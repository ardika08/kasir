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
      className="mt-3 border-t border-dashed border-slate-300 pt-2 text-center"
    >
      <p className="text-[10px] font-semibold tracking-wide text-slate-500">KasirPro</p>
      <p className="mt-0.5 text-[9.5px] text-slate-400">Lebih dari Sekadar Kasir.</p>
    </div>
  );
}

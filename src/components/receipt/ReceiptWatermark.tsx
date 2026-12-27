import type { CSSProperties } from "react";
import BrandLogo from "../brand/BrandLogo";

type ReceiptWatermarkProps = {
  hidden?: boolean;
  brand?: string;
};

/**
 * Footer branding KasirFlow untuk struk versi gratis.
 * Monokrom (currentColor) agar tetap terbaca pada printer thermal 58mm/80mm.
 */
export default function ReceiptWatermark({
  hidden = false,
  brand = "KasirFlow",
}: ReceiptWatermarkProps) {
  if (hidden) return null;

  const monochrome = {
    "--brand": "currentColor",
    "--logo-text": "currentColor",
  } as CSSProperties;

  return (
    <div
      data-receipt-watermark
      className="mt-3 border-t border-dashed border-black/40 pt-2 text-center text-black"
    >
      <span
        className="inline-flex items-center justify-center gap-1.5"
        style={monochrome}
      >
        <BrandLogo variant="mark" className="h-5 w-5 shrink-0" label={null} />
        <span className="text-[13px] font-bold tracking-wide">{brand}</span>
      </span>
    </div>
  );
}

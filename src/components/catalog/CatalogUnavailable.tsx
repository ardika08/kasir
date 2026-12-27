import { RefreshCw, Store } from "lucide-react";
import BrandLogo from "../brand/BrandLogo";

type CatalogUnavailableProps =
  | { kind: "loading" }
  | { kind: "closed" }
  | { kind: "not_found" }
  | { kind: "error"; message: string; onRetry?: () => void };

export default function CatalogUnavailable(props: CatalogUnavailableProps) {
  const title =
    props.kind === "loading"
      ? "Memuat katalog..."
      : props.kind === "closed"
        ? "Katalog sedang tutup"
        : props.kind === "not_found"
          ? "Katalog tidak ditemukan"
          : "Katalog gagal dimuat";

  const message =
    props.kind === "loading"
      ? "Menyiapkan daftar produk toko."
      : props.kind === "closed"
        ? "Toko belum menerima pesanan online saat ini. Silakan hubungi toko untuk memesan langsung."
        : props.kind === "not_found"
          ? "Tautan katalog mungkin salah atau sudah tidak digunakan."
          : props.message;

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
        <main className="border border-line bg-surface px-5 py-10 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-[8px] bg-surface-muted text-muted">
            <Store className="size-6" aria-hidden />
          </span>
          <p className="mt-4 text-[16px] font-semibold" role={props.kind === "loading" ? "status" : undefined}>
            {title}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            {message}
          </p>
          {props.kind === "error" && props.onRetry && (
            <button
              type="button"
              onClick={props.onRetry}
              className="mt-5 inline-flex h-12 items-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <RefreshCw className="size-4" aria-hidden />
              Coba lagi
            </button>
          )}
        </main>

        <footer className="mt-6 border-t border-line pt-4 text-center">
          <p className="flex items-center justify-center gap-1.5 text-[12px] text-muted">
            <BrandLogo variant="mark" className="h-5 w-5 shrink-0" label={null} />
            <span>
              Dibuat dengan <span className="font-semibold text-foreground">KasirFlow</span>
            </span>
          </p>
        </footer>
      </div>
    </div>
  );
}

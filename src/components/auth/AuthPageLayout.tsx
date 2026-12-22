import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../lib/hooks";

type AuthPageLayoutProps = {
  title: string;
  description: ReactNode;
  children: ReactNode;
};

export default function AuthPageLayout({
  title,
  description,
  children,
}: AuthPageLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex min-h-dvh w-full max-w-[1180px] flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-10 place-items-center rounded-[6px] bg-brand text-[18px] font-bold text-on-brand"
            >
              K
            </span>
            <div>
              <p className="text-[18px] font-bold leading-tight">KasirPro</p>
              <p className="text-[13px] leading-tight text-muted">Buku kas warung</p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label={theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            title={theme === "dark" ? "Mode terang" : "Mode gelap"}
          >
            {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </button>
        </header>

        <main className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-16 lg:py-12">
          <section className="hidden lg:block" aria-label="Tentang KasirPro">
            <h1 className="max-w-lg text-[2.5rem] font-bold leading-[1.15] tracking-tight">
              Catat penjualan rapi, tetap jalan walau internet putus.
            </h1>
            <div className="mt-6 max-w-md border-y border-line">
              {[
                ["Kasir & open bill", "Transaksi cepat dengan keranjang dan struk."],
                ["Stok & produk", "Harga, satuan, supplier, dan riwayat stok."],
                ["Laporan & pesanan", "Ringkasan harian dan pesanan katalog WhatsApp."],
              ].map(([feature, body]) => (
                <div key={feature} className="border-b border-line py-3.5 last:border-b-0">
                  <p className="text-[15px] font-semibold">{feature}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>
          </section>

          <section
            aria-labelledby="auth-card-title"
            className="mx-auto w-full max-w-[420px] rounded-[8px] border border-line bg-surface p-5 sm:p-6"
          >
            <h2
              id="auth-card-title"
              className="text-[22px] font-bold leading-tight tracking-tight"
            >
              {title}
            </h2>
            <div className="mt-1.5 text-[14px] leading-relaxed text-muted">{description}</div>
            {children}
          </section>
        </main>
      </div>
    </div>
  );
}

export function authInputClass(hasError: boolean): string {
  return [
    "h-12 w-full rounded-[6px] border-[1.5px] bg-surface px-3 text-[16px] text-foreground outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none",
    hasError ? "border-danger" : "border-line",
  ].join(" ");
}

export function AuthFieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-[13px] font-medium text-danger">
      {message}
    </p>
  );
}

export function AuthFormAlert({ id, message }: { id?: string; message: string | null }) {
  if (!message) return null;
  return (
    <div
      id={id}
      role="alert"
      aria-live="assertive"
      className="rounded-[6px] border border-danger/45 bg-danger-soft px-3 py-2.5 text-[14px] font-medium leading-snug text-danger"
    >
      {message}
    </div>
  );
}

export function AuthNotice({
  tone = "success",
  children,
}: {
  tone?: "success" | "warning";
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className={[
        "mt-4 rounded-[6px] border px-3 py-2.5 text-[13px] leading-relaxed",
        tone === "success"
          ? "border-success/45 bg-success-soft text-success"
          : "border-warning/55 bg-warning-soft text-warning",
      ].join(" ")}
    >
      {children}
    </div>
  );
}

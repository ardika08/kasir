import { ArrowLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

type PlaceholderPageProps = {
  title: string;
  description: string;
  upcoming: string[];
};

/** Rute yang sudah tersedia untuk bagian pengaturan tertentu. */
const routes: Record<string, string> = {
  "Pengguna & hak akses": "/pengaturan/pengguna",
  "Perangkat kasir": "/pengaturan/perangkat",
};

export default function PlaceholderPage({ title, description, upcoming }: PlaceholderPageProps) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">{description}</p>
      </div>

      <section aria-label="Daftar pengaturan" className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-[16px] font-bold leading-tight">Pengaturan tersedia</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {upcoming.length} bagian, sebagian sudah bisa dibuka.
          </p>
        </div>

        <ul className="divide-y divide-line">
          {upcoming.map((item) => {
            const route = routes[item];

            return (
              <li key={item} className="min-h-[44px]">
                {route ? (
                  <Link
                    to={route}
                    className="flex min-h-[44px] items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold">{item}</span>
                      <span className="mt-0.5 block text-[13px] text-muted">Tersedia sekarang</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted/60" aria-hidden />
                  </Link>
                ) : (
                  <div className="flex min-h-[44px] items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium text-muted">{item}</span>
                      <span className="mt-0.5 block text-[13px] text-muted">Akan segera hadir</span>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[13px] text-muted">
        <span>Bagian lain akan ditambahkan bertahap.</span>
        <Link
          to="/"
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Kembali ke Kasir
        </Link>
      </div>
    </div>
  );
}

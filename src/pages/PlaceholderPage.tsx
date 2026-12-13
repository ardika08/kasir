import { ArrowLeft, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

type PlaceholderPageProps = {
  title: string;
  description: string;
  upcoming: string[];
};

export default function PlaceholderPage({ title, description, upcoming }: PlaceholderPageProps) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight md:text-[28px]">{title}</h1>
        <p className="mt-0.5 text-[13px] text-muted md:text-[14px]">{description}</p>
      </div>

      <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center card-shadow md:py-16">
        <span className="mx-auto grid size-12 place-items-center rounded-lg bg-brand-soft text-brand">
          <Sparkles className="size-6" strokeWidth={1.8} />
        </span>
        <h2 className="mt-4 text-[15px] font-semibold">Halaman ini sedang disiapkan</h2>
        <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-muted">
          Fitur akan dibangun bertahap mengikuti roadmap. Untuk sekarang, alur kasir dan laporan
          sudah bisa dicoba.
        </p>

        <ul className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-1.5">
          {upcoming.map((item) => (
            <li
              key={item}
              className="rounded-md border border-line bg-surface-muted px-2.5 py-1 text-[12px] font-medium text-muted"
            >
              {item}
            </li>
          ))}
        </ul>

        <Link
          to="/"
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Kasir
        </Link>
      </div>
    </div>
  );
}

import type { ReactNode } from "react";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { storeProfile } from "../../data/mock";

type TopBarStoreProps = {
  /** Status sync untuk HP; tampil di baris kedua menggantikan alamat. */
  status?: ReactNode;
};

function storeInitials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "K";
}

export default function TopBarStore({ status }: TopBarStoreProps) {
  const { store } = useCurrentUser();
  const name = store?.name || storeProfile.name;
  // Toko baru belum punya alamat: jangan tampilkan alamat toko contoh.
  const address = store ? (store.address ?? "") : storeProfile.address;
  const initials = store ? storeInitials(store.name) : storeProfile.initials;

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-brand text-[13px] font-bold text-on-brand md:hidden"
      >
        {initials}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[16px] font-bold leading-tight text-foreground">
          {name}
        </p>
        {address !== "" && (
          <p className="hidden truncate text-[13px] leading-tight text-muted sm:block">
            {address}
          </p>
        )}
        {status}
      </div>
    </div>
  );
}

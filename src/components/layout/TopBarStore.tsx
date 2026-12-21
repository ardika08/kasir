import type { ReactNode } from "react";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { storeProfile } from "../../data/mock";

type TopBarStoreProps = {
  /** Status sync untuk HP; tampil di baris kedua menggantikan alamat. */
  status?: ReactNode;
};

export default function TopBarStore({ status }: TopBarStoreProps) {
  const { store } = useCurrentUser();
  const name = store?.name || storeProfile.name;
  const address = store?.address || storeProfile.address;

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-brand text-[13px] font-bold text-on-brand md:hidden"
      >
        {storeProfile.initials}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[16px] font-bold leading-tight text-foreground">
          {name}
        </p>
        <p className="hidden truncate text-[13px] leading-tight text-muted sm:block">
          {address}
        </p>
        {status}
      </div>
    </div>
  );
}

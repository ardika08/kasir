import { ChevronDown } from "lucide-react";
import { storeProfile } from "../../data/mock";

export default function TopBarStore() {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-[12px] font-semibold tracking-wide text-white md:hidden">
        {storeProfile.initials}
      </span>
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <p className="truncate text-[14.5px] font-semibold leading-tight text-foreground">
            {storeProfile.name}
          </p>
          <ChevronDown className="size-3 shrink-0 text-muted" />
        </div>
        <p className="hidden truncate text-[12.5px] leading-tight text-muted sm:block">
          {storeProfile.address}
        </p>
      </div>
    </div>
  );
}

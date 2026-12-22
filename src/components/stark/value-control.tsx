import type { ReactNode } from "react";
import { ChevronsUpDown } from "lucide-react";

/** Shows that a value can be changed. Goes in a Row that opens the choices. */
export function ValueControl({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-[38px] shrink-0 items-center gap-1.5 rounded-[12px] bg-raised pr-[9px] pl-[13px] text-[15px] font-medium whitespace-nowrap text-foreground">
      {children}
      <ChevronsUpDown aria-hidden className="size-[15px] text-muted-foreground" />
    </span>
  );
}

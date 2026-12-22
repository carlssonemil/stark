import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Side by side from 1024px, stacked below. */
export function PageColumns({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[1.35fr_1fr] lg:items-start lg:gap-[26px]">
      <div className="min-w-0">{left}</div>
      <div className="min-w-0">{right}</div>
    </div>
  );
}

/** One centred column. Phones always use the full width, up to 480px. */
export function PageColumn({ width, children, className }: { width: 480 | 640; children: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto w-full max-w-[480px]", width === 640 && "lg:max-w-[640px]", className)}>{children}</div>
  );
}

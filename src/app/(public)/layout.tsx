import type { ReactNode } from "react";

import { PageColumn } from "@/components/stark/page-columns";

/** Pages anyone can read, also without a login. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-[calc(40px+env(safe-area-inset-bottom))] lg:pt-7">
      <PageColumn width={640}>{children}</PageColumn>
    </main>
  );
}

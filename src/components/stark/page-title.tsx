import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

type PageTitleProps = {
  children: ReactNode;
  detail?: ReactNode;
  back?: { href: string; label: string };
};

export function PageTitle({ children, detail, back }: PageTitleProps) {
  return (
    <header className="px-1">
      {back && (
        <Link
          href={back.href}
          className="-mt-2 mb-1 -ml-1.5 inline-flex h-11 items-center gap-0.5 rounded-lg pr-3 font-medium outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft aria-hidden className="size-[22px]" />
          {back.label}
        </Link>
      )}
      <h1 className="text-[32px] leading-[1.12] font-semibold tracking-[-0.045em]">{children}</h1>
      {detail != null && <p className="mt-1 text-muted-foreground">{detail}</p>}
    </header>
  );
}

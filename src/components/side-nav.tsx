"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { forgetScroll } from "@/lib/kept-scroll";
import { cn } from "@/lib/utils";
import { isActiveNavItem, NAV_ITEMS } from "@/lib/nav-items";

export function SideNav({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <aside className={cn("flex w-[204px] shrink-0 flex-col border-r px-3.5 py-[26px]", className)}>
      <span className="mx-3 mb-[22px] text-[26px] leading-[1.35] font-semibold tracking-[-0.05em]">Stark</span>
      <nav className="flex flex-col">
        {NAV_ITEMS.map(({ href, icon: Icon, label }) => {
          const active = isActiveNavItem(href, pathname);
          return (
            <Link
              key={href}
              href={href}
              onClick={forgetScroll}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-[46px] items-center gap-3 rounded-[14px] px-3 text-[16px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden className="size-[21px]" />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

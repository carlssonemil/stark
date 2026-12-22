"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { forgetScroll } from "@/lib/kept-scroll";
import { cn } from "@/lib/utils";
import { isActiveNavItem, NAV_ITEMS } from "@/lib/nav-items";

export function BottomNav({ className }: { className?: string }) {
  const pathname = usePathname();
  // Forms have their own button there.
  if (pathname.endsWith("/edit") || pathname.startsWith("/planner/template/")) return null;

  return (
    <nav className={cn("shrink-0 border-t pb-[env(safe-area-inset-bottom)]", className)}>
      <div className="mx-auto flex h-[66px] max-w-[480px] items-stretch px-1.5">
        {NAV_ITEMS.map(({ href, icon: Icon, label }) => {
          const active = isActiveNavItem(href, pathname);
          return (
            <Link
              key={href}
              href={href}
              onClick={forgetScroll}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                active ? "text-foreground" : "text-muted-foreground",
              )}
            >
              <Icon aria-hidden className="size-[22px]" />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

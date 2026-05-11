"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, History, Calendar, BarChart2, User, BicepsFlexed } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", icon: Home, label: "Home" },
  { href: "/history", icon: History, label: "History" },
  { href: "/planner", icon: Calendar, label: "Plan" },
  { href: "/stats", icon: BarChart2, label: "Stats" },
  { href: "/profile", icon: User, label: "Me" },
];

export function SideNav({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        "flex w-56 flex-col border-r bg-background p-3 pt-6",
        className
      )}
    >
      <div className="mb-6 px-3 flex items-center gap-2">
        <BicepsFlexed className="h-5 w-5 text-primary -translate-y-px" />
        <span className="text-xl font-bold tracking-tight text-foreground">
          Stark
        </span>
      </div>
      <nav className="flex flex-1 flex-col gap-1">
        {items.map(({ href, icon: Icon, label }) => {
          const isActive =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
                isActive
                  ? "bg-primary/10 font-medium text-foreground [&>svg]:text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={isActive ? 2.5 : 1.75} />
              {label}
            </Link>
          );
        })}
      </nav>

    </aside>
  );
}

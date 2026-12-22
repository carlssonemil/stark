import { Calendar, ChartNoAxesColumn, Clock, Home, User, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; icon: LucideIcon; label: string };

export const NAV_ITEMS: NavItem[] = [
  { href: "/", icon: Home, label: "Home" },
  { href: "/history", icon: Clock, label: "History" },
  { href: "/planner", icon: Calendar, label: "Plan" },
  { href: "/stats", icon: ChartNoAxesColumn, label: "Progress" },
  { href: "/profile", icon: User, label: "Me" },
];

/** Exercises are reached from Progress, so they count as part of it. */
export function isActiveNavItem(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href) || (href === "/stats" && pathname.startsWith("/exercises"));
}

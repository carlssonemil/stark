import { Home, History, Calendar, BarChart2, User, type LucideIcon } from "lucide-react";

export const NAV_ITEMS: { href: string; icon: LucideIcon; label: string }[] = [
  { href: "/", icon: Home, label: "Home" },
  { href: "/history", icon: History, label: "History" },
  { href: "/planner", icon: Calendar, label: "Plan" },
  { href: "/stats", icon: BarChart2, label: "Stats" },
  { href: "/profile", icon: User, label: "Me" },
];

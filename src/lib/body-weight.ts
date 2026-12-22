import { addDays, dayKey, relativeDay } from "@/lib/dates";
import { formatWeight } from "@/lib/format";
import type { WeightUnit } from "@/lib/utils";
import type { Point } from "@/lib/workout/progress";

export type WeightLog = { id: string; weight: number; loggedAt: string };

/** One point a day for the last 12 weeks, oldest first. The latest is always there. */
export function weightPoints(logs: WeightLog[], timeZone: string, today: string): Point[] {
  const byDay = new Map(
    logs
      .toSorted((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt))
      .map((log) => [dayKey(log.loggedAt, timeZone), log.weight] as const),
  );
  const points = [...byDay].map(([day, value]) => ({ day, value }));
  const recent = points.filter((p) => p.day >= addDays(today, -84));
  return recent.length > 0 ? recent : points.slice(-1);
}

/** "on 1 December", "on Monday", "yesterday" */
const onDay = (day: string, today: string) => relativeDay(day, today).replace(/^(?=\d)/, "on ");

export function describeChange(points: Point[], unit: WeightUnit, today: string): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (points.length === 1) return `Logged ${onDay(first.day, today)}`;
  const change = Math.round((last.value - first.value) * 10) / 10;
  if (change === 0) return `Same as ${onDay(first.day, today)}`;
  return `${change > 0 ? "Up" : "Down"} ${formatWeight(Math.abs(change), unit)} since ${relativeDay(first.day, today).replace(/^on /, "")}`;
}

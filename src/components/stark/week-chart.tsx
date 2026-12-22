"use client";

import { useRef } from "react";

import { dayAndMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { WeekTotals } from "@/lib/workout/progress";

export type WeekMeasure = Exclude<keyof WeekTotals, "week">;

type WeekChartProps = {
  /** Oldest first, and never empty. */
  weeks: WeekTotals[];
  measure: WeekMeasure;
  format: (value: number | null) => string;
  selected: number | null;
  onSelect: (index: number | null) => void;
};

/** A bar per week. Pointing at one selects it, and so does a tap. */
export function WeekChart({ weeks, measure, format, selected, onSelect }: WeekChartProps) {
  const pointer = useRef("");
  const last = weeks.length - 1;
  const highest = Math.max(...weeks.map((w) => w[measure] ?? 0), 0);
  const current = selected ?? last;
  const nameOf = (week: WeekTotals) => dayAndMonth(week.week, weeks[last].week);

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = Math.min(last, Math.max(0, current + by));
    onSelect(next);
    e.currentTarget.querySelectorAll("button")[next].focus();
  };

  return (
    <div>
      <div
        role="group"
        aria-label="Weeks"
        onKeyDown={onKeyDown}
        onPointerLeave={(e) => e.pointerType === "mouse" && onSelect(null)}
        className={cn("flex h-[120px] items-end lg:h-[176px]", weeks.length > 60 ? "gap-px" : weeks.length > 30 ? "gap-0.5" : "gap-[3px] lg:gap-2")}
      >
        {weeks.map((week, i) => (
          <button
            key={week.week}
            type="button"
            aria-label={`Week of ${nameOf(week)}: ${format(week[measure])}`}
            aria-pressed={i === selected}
            // One stop for the Tab key. The arrow keys do the rest.
            tabIndex={i === current ? 0 : -1}
            onPointerDown={(e) => {
              pointer.current = e.pointerType;
            }}
            onPointerEnter={(e) => e.pointerType === "mouse" && onSelect(i)}
            onClick={() => onSelect(i === selected && pointer.current !== "mouse" ? null : i)}
            className="flex h-full min-w-0 flex-1 items-end rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn("block min-h-[3px] w-full rounded-[4px] transition-colors", i === current ? "bg-primary" : "bg-raised")}
              style={{ height: highest > 0 ? `${((week[measure] ?? 0) / highest) * 100}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-[14px] text-muted-foreground">
        <span>{last > 0 && nameOf(weeks[0])}</span>
        <span>This week</span>
      </div>
    </div>
  );
}

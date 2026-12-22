"use client";

import { useRef } from "react";

import { dayAndMonth, monthName } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Totals } from "@/lib/workout/progress";

export type WeekMeasure = Exclude<keyof Totals, "start">;

type WeekChartProps = {
  by: "week" | "month";
  /** Oldest first, and never empty. */
  totals: Totals[];
  measure: WeekMeasure;
  format: (value: number | null) => string;
  selected: number | null;
  onSelect: (index: number | null) => void;
};

/** A bar per week or month. Pointing at one selects it, and so does a tap. */
export function WeekChart({ by, totals, measure, format, selected, onSelect }: WeekChartProps) {
  const pointer = useRef("");
  const last = totals.length - 1;
  const highest = Math.max(...totals.map((t) => t[measure] ?? 0), 0);
  const current = selected ?? last;
  const nameOf = ({ start }: Totals) => (by === "month" ? monthName : dayAndMonth)(start, totals[last].start);

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = Math.min(last, Math.max(0, current + by));
    onSelect(next);
    e.currentTarget.querySelectorAll("button")[next].focus();
  };

  return (
    <div className="flex flex-1 flex-col">
      <div
        role="group"
        aria-label={by === "month" ? "Months" : "Weeks"}
        onKeyDown={onKeyDown}
        onPointerLeave={(e) => e.pointerType === "mouse" && onSelect(null)}
        className={cn("flex min-h-[120px] flex-1 lg:min-h-[176px]", totals.length > 60 ? "gap-px" : totals.length > 30 ? "gap-0.5 lg:gap-1" : "gap-[3px] lg:gap-2")}
      >
        {totals.map((bar, i) => (
          <button
            key={bar.start}
            type="button"
            aria-label={`${by === "week" ? "Week of " : ""}${nameOf(bar)}: ${format(bar[measure])}`}
            aria-pressed={i === selected}
            // One stop for the Tab key. The arrow keys do the rest.
            tabIndex={i === current ? 0 : -1}
            onPointerDown={(e) => {
              pointer.current = e.pointerType;
            }}
            onPointerEnter={(e) => e.pointerType === "mouse" && onSelect(i)}
            onClick={() => onSelect(i === selected && pointer.current !== "mouse" ? null : i)}
            className="flex min-w-0 flex-1 items-end rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn("block min-h-[3px] w-full rounded-[4px] transition-colors", i === current ? "bg-primary" : "bg-raised")}
              style={{ height: highest > 0 ? `${((bar[measure] ?? 0) / highest) * 100}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-[14px] text-muted-foreground">
        <span>{last > 0 && nameOf(totals[0])}</span>
        <span>This {by}</span>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";

import { relativeDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Point } from "@/lib/workout/progress";

type TrendChartProps = {
  /** Oldest first. */
  points: Point[];
  format: (value: number) => string;
  /** In pixels. */
  height: number;
  /** What it's about, for screen readers. */
  label: string;
  today: string;
  /** Lets you drag along the line, or use the arrow keys. Otherwise it only reacts to a mouse. */
  scrub?: boolean;
  className?: string;
};

const DAY_MS = 86_400_000;
const KEYS: Record<string, (i: number, last: number) => number> = {
  ArrowLeft: (i) => i - 1,
  ArrowDown: (i) => i - 1,
  ArrowRight: (i) => i + 1,
  ArrowUp: (i) => i + 1,
  Home: () => 0,
  End: (_, last) => last,
};

/** Percent from the left and top. A small change stays a small slope. */
function place(points: Point[]): { x: number; y: number }[] {
  const times = points.map((p) => Date.parse(p.day) / DAY_MS);
  const from = times[0];
  const length = times[times.length - 1] - from;
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const range = Math.max(high - low, high * 0.05);
  const middle = (low + high) / 2;
  return points.map((p, i) => ({
    x: length > 0 ? ((times[i] - from) / length) * 100 : 100,
    y: 50 - ((p.value - middle) / range) * 100,
  }));
}

/** A line with a dot at the end, or where you point. */
export function TrendChart({ points, format, height, label, today, scrub, className }: TrendChartProps) {
  const [active, setActive] = useState<number | null>(null);
  if (points.length === 0) return null;

  const last = points.length - 1;
  const places = place(points);
  // The period can change while a point is active.
  const at = active === null ? last : Math.min(active, last);
  const on = (day: string) => relativeDay(day, today);
  const onDay = (day: string) => on(day).replace(/^(?=\d)/, "on ");
  const highest = Math.max(...points.map((p) => p.value));
  const summary =
    last === 0
      ? `${label}: ${format(points[0].value)} ${onDay(points[0].day)}.`
      : `${label}: from ${format(points[0].value)} ${onDay(points[0].day)} to ${format(points[last].value)} ${onDay(points[last].day)}, highest ${format(highest)}.`;

  const pointAt = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 100;
    setActive(places.reduce((near, p, i) => (Math.abs(p.x - x) < Math.abs(places[near].x - x) ? i : near), 0));
  };
  const forMouse = {
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" || (scrub && e.buttons > 0)) pointAt(e);
    },
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && setActive(null),
  };
  const asSlider = {
    role: "slider",
    tabIndex: 0,
    "aria-valuemin": 0,
    "aria-valuemax": last,
    "aria-valuenow": at,
    "aria-valuetext": `${format(points[at].value)}, ${on(points[at].day)}`,
    onPointerDown: pointAt,
    onKeyDown: (e: React.KeyboardEvent) => {
      const move = KEYS[e.key];
      if (!move) return;
      e.preventDefault();
      setActive(Math.min(last, Math.max(0, move(at, last))));
    },
    onBlur: () => setActive(null),
  };

  return (
    <div className={className}>
      {scrub && (
        <p aria-hidden className="mb-3 h-[22px] text-muted-foreground">
          {active === null ? (
            last > 0 && (
              <>
                <span className="pointer-coarse:hidden">Point at the line to see each workout</span>
                <span className="hidden pointer-coarse:inline">Drag along the line to see each workout</span>
              </>
            )
          ) : (
            <>
              <b className="font-semibold text-foreground">{format(points[at].value)}</b> {onDay(points[at].day)}
            </>
          )}
        </p>
      )}
      <div
        {...(scrub ? asSlider : { role: "img" })}
        {...forMouse}
        aria-label={summary}
        // The dot sticks out at the edges
        className={cn(
          "relative mx-[7px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-8 focus-visible:ring-offset-background",
          scrub && "cursor-crosshair touch-pan-y rounded-sm select-none",
        )}
        style={{ height }}
      >
        <div aria-hidden className="absolute inset-x-0 inset-y-2">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <path
              d={places.map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("")}
              vectorEffect="non-scaling-stroke"
              className="fill-none stroke-primary stroke-3 [stroke-linecap:round] [stroke-linejoin:round]"
            />
          </svg>
          {active !== null && (
            <span className="absolute -inset-y-2 w-px bg-muted-foreground/60" style={{ left: `${places[at].x}%` }} />
          )}
          <span
            className="absolute size-3.5 -translate-1/2 rounded-full border-[2.5px] border-background bg-primary"
            style={{ left: `${places[at].x}%`, top: `${places[at].y}%` }}
          />
          {!scrub && active !== null && (
            <span
              className="absolute -top-7 rounded-full bg-foreground px-2.5 py-1 text-[13px] whitespace-nowrap text-background"
              // Slides from its left to its right edge, so it always stays inside the chart
              style={{ left: `${places[at].x}%`, translate: `-${places[at].x}%` }}
            >
              <b className="font-semibold">{format(points[at].value)}</b> <span>{onDay(points[at].day)}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

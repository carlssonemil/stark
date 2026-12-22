"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";

import { SegmentBar } from "@/components/stark/segment-bar";
import { exerciseName, formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";
import { nextStep, type WorkoutItem } from "@/lib/workout/items";
import { useWorkoutStore } from "@/stores/workout-store";

/** How long the workout has lasted, ticking every second. */
export function Elapsed({ plain }: { plain?: boolean }) {
  const startedAt = useWorkoutStore((s) => s.startedAt);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const time = formatClock(startedAt ? Math.floor((now - startedAt.getTime()) / 1000) : 0);
  if (plain) return time;
  return (
    <span className="shrink-0 text-muted-foreground">
      <span className="sr-only">Time so far </span>
      {time}
    </span>
  );
}

type WorkoutHeaderProps = {
  items: WorkoutItem[];
  currentKey: string;
  onOpenList: () => void;
};

/** How far you've come and what you're looking at. Opens the list of exercises. */
export function WorkoutHeader({ items, currentKey, onOpenList }: WorkoutHeaderProps) {
  const current = items.find((i) => i.key === currentKey);
  const step = current && nextStep(current);
  // In a superset, the exercise to do now
  const name = step ? exerciseName(step.exercise.name) : (current?.name ?? "");
  const finished = items.filter((i) => nextStep(i) === null).length;

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpenList}
      className="flex w-full shrink-0 flex-col gap-[18px] rounded-b-[20px] px-5 pt-[calc(24px+env(safe-area-inset-top))] pb-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="flex items-center justify-between gap-3">
        <span
          className={cn(
            "flex min-h-[30px] min-w-0 items-center gap-1 font-semibold tracking-[-0.03em]",
            name.length > 18 ? "text-[18px] leading-[1.2]" : "text-[22px] leading-[30px]",
          )}
        >
          <span className="line-clamp-2 min-w-0 text-balance">{name}</span>
          <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <span className="sr-only">. Show all exercises. </span>
        </span>
        <Elapsed />
      </span>
      {/* First on screen, but read after the name */}
      <span className="-order-1 block">
        <SegmentBar
          label={`${finished} of ${items.length} exercises done`}
          segments={items.map((i) => ({ done: i.total ? i.done / i.total : 0, current: i.key === currentKey }))}
        />
      </span>
    </button>
  );
}

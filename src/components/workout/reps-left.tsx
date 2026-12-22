"use client";

import { exerciseName, midSentence } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FinishedSet } from "@/lib/workout/items";

type RepsLeftProps = {
  sets: FinishedSet[];
  onChange: (finished: FinishedSet, repsLeft: number | null) => void;
};

/** Asks how many more reps you could have done. Optional, and only for weights. */
export function RepsLeft({ sets, onChange }: RepsLeftProps) {
  const asked = sets.filter(({ exercise, set }) => exercise.trackingType === "weight_reps" && !set.isWarmup);
  if (asked.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {asked.map((finished, i) => {
        const { exercise, set } = finished;
        const question =
          asked.length === 1 ? "How many more reps could you do?" : `Reps left after ${midSentence(exercise.name)}`;
        return (
          <div key={set.localId}>
            <p aria-hidden className={cn("mb-2", i > 0 && "text-muted-foreground")}>
              {i > 0 ? exerciseName(exercise.name) : question}
            </p>
            <div role="group" aria-label={question} className="flex gap-[7px]">
              {[0, 1, 2, 3, 4, 5].map((n) => {
                const selected = set.rir === n;
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange(finished, selected ? null : n)}
                    className={cn(
                      "h-[46px] min-w-0 flex-1 rounded-[14px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      selected ? "bg-foreground text-background" : "bg-secondary hover:bg-raised",
                    )}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

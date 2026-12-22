import { ChevronRight } from "lucide-react";

import { formatClock, midSentence } from "@/lib/format";
import { cn } from "@/lib/utils";
import { warmupSets, workingSets, type Step, type WorkoutItem } from "@/lib/workout/items";

/** The exercise that is resting while you look at another one. */
export type RestElsewhere = { name: string; remaining: number; onReturn: () => void };

type SetLineProps = {
  item: WorkoutItem;
  /** Null when every set is done. */
  step: Step | null;
  resting?: boolean;
  elsewhere: RestElsewhere | null;
  onOpen: () => void;
};

function labelOf(item: WorkoutItem, step: Step | null) {
  if (!step) return item.isSuperset ? "All rounds done" : "All sets done";
  if (step.set.isWarmup) return `Warm-up ${step.position} of ${warmupSets(step.exercise).length}`;
  return item.isSuperset
    ? `Round ${step.position} of ${item.total}`
    : `Set ${step.position} of ${workingSets(step.exercise).length}`;
}

/** "Set 3 of 4", with a dot for every set. Opens the exercise's sets and options. */
export function SetLine({ item, step, resting, elsewhere, onOpen }: SetLineProps) {
  const label = labelOf(item, step);
  const sets = (step?.exercise ?? item.members[0]).sets;

  return (
    <div className="flex shrink-0 items-center gap-3">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={onOpen}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg text-left text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn("whitespace-nowrap", !elsewhere && "flex-1")}>
          {resting ? `Up next, ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label}
        </span>
        {!elsewhere && (
          <span aria-hidden className="flex min-w-0 items-center gap-[5px] overflow-hidden">
            {sets.map((set) => {
              const current = set.localId === step?.set.localId;
              return (
                <span
                  key={set.localId}
                  className={cn(
                    "shrink-0 rounded-full",
                    set.isWarmup ? (current ? "size-2" : "size-1.5") : "size-2.5",
                    current
                      ? cn("border-foreground", set.isWarmup ? "border-2" : "border-[2.5px]")
                      : set.completed
                        ? "bg-primary"
                        : "bg-raised",
                  )}
                />
              );
            })}
          </span>
        )}
        <ChevronRight aria-hidden className="size-5 shrink-0" />
        <span className="sr-only">. Show sets and options</span>
      </button>
      {elsewhere && (
        <button
          type="button"
          onClick={elsewhere.onReturn}
          className="relative h-9 shrink-0 rounded-full bg-foreground px-[13px] text-[15px] text-background outline-none after:absolute after:-inset-1.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Rest <b className="font-semibold">{formatClock(elsewhere.remaining)}</b>
          <span className="sr-only">. Back to {midSentence(elsewhere.name)}</span>
        </button>
      )}
    </div>
  );
}

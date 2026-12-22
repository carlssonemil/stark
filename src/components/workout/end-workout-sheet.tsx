"use client";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { MainButton } from "@/components/stark/main-button";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { formatNumber } from "@/lib/format";
import { workingSets } from "@/lib/workout/items";
import { useWorkoutStore } from "@/stores/workout-store";
import { Elapsed } from "./workout-header";

type EndWorkoutSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The workout is being saved. */
  pending: boolean;
  onEnd: () => void;
  onDiscard: () => void;
};

function describe(done: number, left: number) {
  if (done === 0) return "You haven't finished any sets, so there's nothing to save.";
  if (left === 0) return "Every set is finished.";
  return left === 1 ? "1 set isn't finished. It won't count." : `${left} sets aren't finished. They won't count.`;
}

export function EndWorkoutSheet({ open, onOpenChange, pending, onEnd, onDiscard }: EndWorkoutSheetProps) {
  const { weightUnit } = useUserPreferences();
  const exercises = useWorkoutStore((s) => s.exercises);
  const sets = exercises.flatMap(workingSets);
  const done = sets.filter((s) => s.completed);
  const lifted = done.reduce((sum, s) => sum + s.weight * s.reps, 0);

  const totals = [
    { label: "Time", value: <Elapsed plain /> },
    { label: "Sets", value: done.length },
    { label: `${weightUnit} lifted`, value: formatNumber(lifted) },
  ];

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => !pending && onOpenChange(next)}
      title="End workout?"
      description={describe(done.length, sets.length - done.length)}
    >
      {done.length > 0 && (
        <>
          <dl className="mt-5 mb-6 grid grid-cols-3 gap-2 px-1">
            {totals.map(({ label, value }) => (
              <div key={label} className="flex min-w-0 flex-col-reverse">
                <dt className="text-[14px] text-muted-foreground">{label}</dt>
                <dd className="text-[min(24px,6.6vw)] font-semibold tracking-[-0.04em]">{value}</dd>
              </div>
            ))}
          </dl>
          <MainButton pending={pending} onClick={onEnd}>
            {pending ? "Saving" : "End workout"}
          </MainButton>
        </>
      )}
      <MainButton tone="grey" className="mt-2.5" disabled={pending} onClick={() => onOpenChange(false)}>
        Keep going
      </MainButton>
      <button
        type="button"
        disabled={pending}
        onClick={onDiscard}
        className="mt-1.5 block h-12 w-full rounded-full text-center font-medium text-destructive outline-none hover:bg-raised/50 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        Discard workout
      </button>
    </BottomSheet>
  );
}

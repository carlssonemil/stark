"use client";

import { useUserPreferences } from "@/contexts/user-preferences-context";
import { midSentence } from "@/lib/format";
import { changeToday, lastTime } from "@/lib/workout/describe";
import { restAfter, stepAfter, type Step, type WorkoutItem } from "@/lib/workout/items";

/** What to know before doing a set: what you did last time, and what follows. */
export function StepNote({ item, step }: { item: WorkoutItem; step: Step }) {
  const units = useUserPreferences();
  const { exercise, set } = step;
  if (set.isWarmup) return <p>Doesn&apos;t count towards your progress</p>;

  const before = exercise.previousSets?.[step.position - 1] ?? exercise.previousSets?.at(-1);
  const last = before && lastTime(exercise.trackingType, before, units);
  const lastLine = last && <p>{last}</p>;

  if (item.isSuperset) {
    const partner = step.endsRound ? null : stepAfter(item, step)?.exercise.name;
    return (
      <>
        {partner && <p className="font-semibold text-foreground">Then {midSentence(partner)}, no rest</p>}
        {!partner && restAfter(item, step) !== null && <p>Rest after this one</p>}
        {lastLine}
      </>
    );
  }
  const change = before && exercise.trackingType === "weight_reps" && changeToday(exercise, set, before, units.weightUnit);
  return (
    <>
      {lastLine}
      {change && <p>{change}</p>}
    </>
  );
}

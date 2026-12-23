"use client";

import { useUserPreferences } from "@/contexts/user-preferences-context";
import { midSentence } from "@/lib/format";
import { changeToday, lastTime } from "@/lib/workout/describe";
import { restAfter, stepAfter, workingSets, type Step, type WorkoutItem } from "@/lib/workout/items";
import { repsToNewBest, type EarlierBests } from "@/lib/workout/new-best";

const BEST_LINES = ["This would be a new best", "One more rep for a new best", "Two more reps for a new best"];

type StepNoteProps = {
  item: WorkoutItem;
  step: Step;
  /** Undefined until they've loaded, and for an exercise you've never done. */
  earlierBests?: EarlierBests;
};

/** What to know before doing a set: what you did last time, how close a new best is, and what follows. */
export function StepNote({ item, step, earlierBests }: StepNoteProps) {
  const units = useUserPreferences();
  const { exercise, set } = step;
  if (set.isWarmup) return <p>Doesn&apos;t count towards your progress</p>;

  const before = exercise.previousSets?.[step.position - 1] ?? exercise.previousSets?.at(-1);
  const last = before && lastTime(exercise.trackingType, before, units);
  const lastLine = last && <p>{last}</p>;

  const finished = workingSets(exercise).filter((s) => s.completed);
  const toBest =
    exercise.trackingType === "weight_reps" && earlierBests ? repsToNewBest(set, earlierBests, finished) : null;
  const bestLine = toBest !== null && <p className="font-semibold text-foreground">{BEST_LINES[toBest]}</p>;

  if (item.isSuperset) {
    const partner = step.endsRound ? null : stepAfter(item, step)?.exercise.name;
    return (
      <>
        {partner && <p className="font-semibold text-foreground">Then {midSentence(partner)}, no rest</p>}
        {!partner && restAfter(item, step) !== null && <p>Rest after this one</p>}
        {bestLine || lastLine}
      </>
    );
  }
  const change = before && exercise.trackingType === "weight_reps" && changeToday(exercise, set, before, units.weightUnit);
  return (
    <>
      {lastLine}
      {bestLine || (change && <p>{change}</p>)}
    </>
  );
}

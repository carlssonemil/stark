"use client";

import { Row } from "@/components/stark/group";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { relativeDay } from "@/lib/dates";
import { exerciseName, formatClock, formatWeight } from "@/lib/format";
import type { WeightUnit } from "@/lib/utils";
import type { ExerciseProgress } from "@/lib/workout/load-progress";
import type { BestKind, ExerciseBest } from "@/lib/workout/progress";
import type { TrackingType } from "@/stores/workout-store";

export const bestLabel = (kind: BestKind, type: TrackingType) =>
  ({
    heaviest: "Heaviest", e1rm: "Estimated max", reps: "Most reps", set: "Biggest set",
    duration: type === "cardio" ? "Longest time" : "Longest hold",
  })[kind];

export function bestValue({ kind, value, set }: ExerciseBest, unit: WeightUnit): string {
  if (kind === "duration") return formatClock(value);
  if (kind === "reps") {
    const reps = `${value}\u00a0${value === 1 ? "rep" : "reps"}`;
    return set.weight > 0 ? `${value} at ${formatWeight(set.weight, unit)}` : reps;
  }
  if (kind === "set") return `${formatWeight(set.weight, unit)}\u00a0×\u00a0${set.reps}`;
  return formatWeight(value, unit);
}

export type LatestBest = { exercise: ExerciseProgress; best: ExerciseBest };

/** Newest first. When you beat several on the same day, only the most telling one is shown. */
export function latestBests(exercises: ExerciseProgress[]): LatestBest[] {
  return exercises
    .flatMap((exercise) =>
      exercise.bests
        .filter((best, i, all) => best.beaten && all.findIndex((b) => b.day === best.day && b.beaten) === i)
        .map((best) => ({ exercise, best })),
    )
    .toSorted((a, b) => b.best.day.localeCompare(a.best.day) || a.exercise.name.localeCompare(b.exercise.name));
}

export function BestRow({ exercise, best, today }: LatestBest & { today: string }) {
  const { weightUnit } = useUserPreferences();
  return (
    <Row
      href={`/exercises/${exercise.id}`}
      label={exerciseName(exercise.name)}
      detail={`${bestLabel(best.kind, exercise.trackingType)}, ${relativeDay(best.day, today).replace("on ", "")}`}
      trailing={<b className="font-semibold text-foreground">{bestValue(best, weightUnit)}</b>}
    />
  );
}

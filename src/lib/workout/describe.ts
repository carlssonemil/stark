import { formatClock, formatNumber, formatWeight } from "@/lib/format";
import { metersToUnit, type DistanceUnit, type WeightUnit } from "@/lib/utils";
import type { PreviousSet, TrackingType, WorkoutExercise } from "@/stores/workout-store";
import { workingSets, type WorkoutItem } from "./items";

export type Units = { weightUnit: WeightUnit; distanceUnit: DistanceUnit };
type SetValues = Pick<PreviousSet, "weight" | "reps" | "durationSeconds" | "distance" | "incline">;

const NBSP = "\u00a0";
const plural = (n: number, word: string) => `${n}${NBSP}${word}${n === 1 ? "" : "s"}`;

/** Time, distance and incline, leaving out what isn't filled in. */
function describeCardio({ durationSeconds, distance, incline }: SetValues, unit: DistanceUnit): string {
  const parts = [
    durationSeconds ? formatClock(durationSeconds) : "",
    distance ? `${formatNumber(metersToUnit(distance, unit))}${NBSP}${unit}` : "",
  ].filter(Boolean);
  if (parts.length > 0 && incline) parts.push(`${parts.pop()} at ${formatNumber(incline)}%`);
  return parts.join(", ");
}

/** "82.5 kg × 8", "1:05" or "12:00, 2.1 km at 4%". Empty when nothing is filled in. */
export function describeSet(type: TrackingType, set: SetValues, units: Units): string {
  if (type === "duration") return set.durationSeconds ? formatClock(set.durationSeconds) : "";
  if (type === "cardio") return describeCardio(set, units.distanceUnit);
  if (set.weight > 0) return `${formatWeight(set.weight, units.weightUnit)}${NBSP}×${NBSP}${set.reps}`;
  return set.reps > 0 ? plural(set.reps, "rep") : "";
}

export function lastTime(type: TrackingType, set: SetValues, units: Units): string | null {
  const text =
    type === "weight_reps" && set.weight > 0
      ? `${formatWeight(set.weight, units.weightUnit)} for ${set.reps}`
      : describeSet(type, set, units);
  return text ? `Last time ${text}` : null;
}

/** What's harder than last time. Says nothing when it isn't. */
export function changeToday(
  exercise: Pick<WorkoutExercise, "isMaxedOut">,
  now: SetValues,
  before: SetValues,
  unit: WeightUnit,
): string | null {
  if (now.weight > before.weight) return `Up ${formatWeight(now.weight - before.weight, unit)} today`;
  const more = now.reps - before.reps;
  if (now.weight < before.weight || more <= 0) return null;
  if (exercise.isMaxedOut && now.weight > 0) return "Heaviest you have, so add reps";
  return more === 1 ? "One more rep today" : `${more} more reps today`;
}

/** A line about a whole item, for lists: "4 × 8 at 82.5 kg". */
export function describeItem(item: WorkoutItem, units: Units): string {
  if (item.isSuperset) return `Superset, ${plural(item.total, "round")}`;
  const [exercise] = item.members;
  const sets = workingSets(exercise);
  const last = sets.at(-1);
  if (!last) return "No sets";
  if (exercise.trackingType === "weight_reps" && last.reps > 0) {
    const weight = last.weight > 0 ? ` at ${formatWeight(last.weight, units.weightUnit)}` : "";
    return `${sets.length}${NBSP}×${NBSP}${last.reps}${weight}`;
  }
  const text = describeSet(exercise.trackingType, last, units);
  if (!text) return plural(sets.length, "set");
  return sets.length === 1 ? text : `${sets.length}${NBSP}×${NBSP}${text}`;
}

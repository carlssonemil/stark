import type { WorkoutExercise, WorkoutSet } from "@/stores/workout-store";

export function formatSetDuration(seconds: number): string {
  if (seconds <= 0) return "0s";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}:${String(s).padStart(2, "0")}`;
}

// Resolves the set that will actually be performed next after a rest break.
// For a superset, rest only starts once the last exercise in the group finishes
// its round, so the next action is the *first* exercise in the group's next round —
// not another set of the exercise that triggered the timer.
export function resolveNextSet(
  exercise: WorkoutExercise,
  allExercises: WorkoutExercise[],
  completedSetLocalId: string
): { exercise: WorkoutExercise; set: WorkoutSet } | null {
  const group = exercise.supersetGroup === null
    ? [exercise]
    : allExercises
        .filter((e) => e.supersetGroup === exercise.supersetGroup)
        .sort((a, b) => a.order - b.order);

  const currentIdx = exercise.sets.findIndex((s) => s.localId === completedSetLocalId);
  if (currentIdx === -1) return null;

  const targetExercise = group[0];
  const targetSet = targetExercise.sets[currentIdx + 1];
  if (!targetSet) return null;

  return { exercise: targetExercise, set: targetSet };
}

// Uses the set's own current-session value (auto-filled from last time and
// editable by the user) so the label stays in sync with in-workout edits.
// Last session's data is never shown here — it isn't necessarily what the
// user is about to do, so an unfilled set just gets a generic prompt.
export function formatNextSetLabel(
  exercise: WorkoutExercise,
  set: WorkoutSet,
  weightUnit: string
): string {
  if (set.isWarmup) return `${exercise.name} — warm-up`;

  if (exercise.trackingType === "weight_reps") {
    if (set.weight > 0) {
      return `${exercise.name} — ${set.weight}${weightUnit} × ${set.reps}`;
    }
    return `${exercise.name} — Time for next set!`;
  }

  if (set.durationSeconds) {
    return `${exercise.name} — ${formatSetDuration(set.durationSeconds)}`;
  }
  return `${exercise.name} — Time for next set!`;
}

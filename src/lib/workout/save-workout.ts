import type { NeonPostgrestClient } from "@neon/postgrest-js";
import { recalculateRecords } from "./detect-prs";
import { workoutVolume, type FinishedSetDetail, type WorkoutDetail } from "./fetch-workout";

const valuesOf = (s: FinishedSetDetail) => ({
  set_number: s.setNumber,
  weight: s.weight,
  reps: s.reps,
  rir: s.rir,
  is_warmup: s.isWarmup,
  duration_seconds: s.durationSeconds,
  distance: s.distance,
  incline: s.incline,
});

/** Working sets count from 1, and warm-ups are all 0, as during a workout. */
function numbered(sets: FinishedSetDetail[]): FinishedSetDetail[] {
  let number = 0;
  return sets.map((s) => ({ ...s, setNumber: s.isWarmup ? 0 : ++number }));
}

/**
 * Saves an edited workout. New exercises and sets bring their own ids. Deletes
 * come last, so a failure halfway loses nothing, and saving again is safe.
 */
export async function saveWorkout(
  before: WorkoutDetail,
  after: WorkoutDetail,
  userId: string,
  db: NeonPostgrestClient,
): Promise<void> {
  if (after.endedAt === null || Date.parse(after.endedAt) < Date.parse(after.startedAt))
    throw new Error("A workout can't end before it starts");

  const exercises = after.exercises.filter((e) => e.sets.length > 0).map((e) => ({ ...e, sets: numbered(e.sets) }));
  const oldExercises = new Set(before.exercises.map((e) => e.id));
  const oldSets = new Map(before.exercises.flatMap((e) => e.sets).map((s) => [s.id, s]));

  const newExercises = exercises.filter((e) => !oldExercises.has(e.id));
  if (newExercises.length > 0)
    await db
      .from("session_exercises")
      .upsert(newExercises.map((e) => ({ id: e.id, session_id: after.id, exercise_id: e.exerciseId, order: e.order })))
      .throwOnError();

  const newSets = exercises.flatMap((e) =>
    e.sets
      .filter((s) => !oldSets.has(s.id))
      .map((s) => ({ id: s.id, session_exercise_id: e.id, ...valuesOf(s), completed_at: after.endedAt })),
  );
  if (newSets.length > 0) await db.from("sets").upsert(newSets).throwOnError();

  const kept = exercises.flatMap((e) => e.sets);
  for (const set of kept) {
    const old = oldSets.get(set.id);
    if (!old || JSON.stringify(valuesOf(old)) === JSON.stringify(valuesOf(set))) continue;
    await db.from("sets").update(valuesOf(set)).eq("id", set.id).throwOnError();
  }

  await db
    .from("workout_sessions")
    .update({ started_at: after.startedAt, ended_at: after.endedAt, total_volume: workoutVolume({ exercises }) })
    .eq("id", after.id)
    .throwOnError();

  const keptExercises = new Set(exercises.map((e) => e.id));
  const keptSets = new Set(kept.map((s) => s.id));
  const goneExercises = before.exercises.filter((e) => !keptExercises.has(e.id));
  // The sets of a deleted exercise go away with it.
  const goneSets = before.exercises
    .filter((e) => keptExercises.has(e.id))
    .flatMap((e) => e.sets)
    .filter((s) => !keptSets.has(s.id));
  if (goneSets.length > 0) await db.from("sets").delete().in("id", goneSets.map((s) => s.id)).throwOnError();
  if (goneExercises.length > 0)
    await db.from("session_exercises").delete().in("id", goneExercises.map((e) => e.id)).throwOnError();

  await recalculateRecords([...before.exercises, ...exercises].map((e) => e.exerciseId), userId, db);
}

/** Safe to run again if it fails halfway. */
export async function deleteWorkout(workout: WorkoutDetail, userId: string, db: NeonPostgrestClient): Promise<void> {
  await db.from("workout_sessions").delete().eq("id", workout.id).throwOnError();
  await recalculateRecords(workout.exercises.map((e) => e.exerciseId), userId, db);
}

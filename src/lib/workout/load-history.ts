import type { NeonPostgrestClient } from "@neon/postgrest-js";
import { dayKey } from "@/lib/dates";
import { fetchAll } from "@/lib/db/fetch-all";
import { workoutSeconds } from "./fetch-workout";

export type HistoryWorkout = {
  id: string;
  day: string;
  /** The template's name, or null for a workout without one. */
  name: string | null;
  seconds: number;
  rating: number | null;
  /** Exercises whose best is still from this workout. */
  bests: number;
};

type WorkoutRow = {
  id: string;
  started_at: string;
  ended_at: string | null;
  rating: number | null;
  workout_templates: { name: string } | null;
  session_exercises: { exercise_id: string }[];
};
type RecordRow = { exercise_id: string; sets: { session_exercises: { session_id: string } } };

/** Every finished workout, newest first. Rejects when it can't be loaded. */
export async function loadHistory(db: NeonPostgrestClient, userId: string, timeZone: string): Promise<HistoryWorkout[]> {
  const [rows, records] = await Promise.all([
    fetchAll<WorkoutRow>(async (from, to) => {
      const { data, error } = await db
        .from("workout_sessions")
        .select("id, started_at, ended_at, rating, workout_templates(name), session_exercises(exercise_id)")
        .eq("user_id", userId)
        .eq("status", "completed")
        .order("started_at", { ascending: false })
        .order("id")
        .range(from, to);
      return { data: data as unknown as WorkoutRow[] | null, error };
    }),
    fetchAll<RecordRow>(async (from, to) => {
      const { data, error } = await db
        .from("personal_records")
        .select("exercise_id, sets!inner(session_exercises!inner(session_id))")
        .eq("user_id", userId)
        .order("id")
        .range(from, to);
      return { data: data as unknown as RecordRow[] | null, error };
    }),
  ]);

  // Goes back in time, so the first workout with an exercise is written last.
  const firstWith = new Map<string, string>();
  for (const row of rows) for (const { exercise_id } of row.session_exercises) firstWith.set(exercise_id, row.id);

  const bests = new Map<string, Set<string>>();
  for (const { exercise_id, sets } of records) {
    const { session_id } = sets.session_exercises;
    if (firstWith.get(exercise_id) === session_id) continue;
    bests.set(session_id, (bests.get(session_id) ?? new Set()).add(exercise_id));
  }

  return rows.map((row) => ({
    id: row.id,
    day: dayKey(row.started_at, timeZone),
    name: row.workout_templates?.name ?? null,
    seconds: workoutSeconds({ startedAt: row.started_at, endedAt: row.ended_at }),
    rating: row.rating,
    bests: bests.get(row.id)?.size ?? 0,
  }));
}

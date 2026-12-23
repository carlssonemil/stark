import type { NeonPostgrestClient } from "@neon/postgrest-js";

import { fetchAll } from "@/lib/db/fetch-all";
import { findBests } from "./detect-prs";

type Lift = { weight: number; reps: number };
/** The best of each kind, from finished workouts. */
export type EarlierBests = ReturnType<typeof findBests<Lift>>;

/** Further away than this isn't worth mentioning. */
const MOST_REPS = 2;

/** How many more reps make the set a new best. 0 when it already is one, null when it's too far off. */
export function repsToNewBest(set: Lift, earlier: EarlierBests, finishedToday: Lift[]): number | null {
  const today = findBests(finishedToday);
  for (let more = 0; more <= MOST_REPS; more++) {
    const now = findBests([{ weight: set.weight, reps: set.reps + more }]);
    const beats = [...now].some(
      ([type, { value }]) => value > Math.max(earlier.get(type)?.value ?? 0, today.get(type)?.value ?? 0),
    );
    if (beats) return more;
  }
  return null;
}

/** By exercise id. Leaves out exercises you've never done. Rejects when they can't be loaded. */
export async function loadEarlierBests(
  db: NeonPostgrestClient,
  userId: string,
  exerciseIds: string[],
): Promise<Map<string, EarlierBests>> {
  type Row = { weight: number; reps: number; session_exercises: { exercise_id: string } };
  const rows = await fetchAll<Row>(async (from, to) => {
    const { data, error } = await db
      .from("sets")
      .select("id, weight, reps, session_exercises!inner(exercise_id, workout_sessions!inner(user_id, status))")
      .in("session_exercises.exercise_id", exerciseIds)
      .eq("session_exercises.workout_sessions.user_id", userId)
      .eq("session_exercises.workout_sessions.status", "completed")
      .eq("is_warmup", false)
      .not("completed_at", "is", null)
      .order("id")
      .range(from, to);
    return { data: data as unknown as Row[] | null, error };
  });
  const byExercise = Map.groupBy(rows, (row) => row.session_exercises.exercise_id);
  return new Map([...byExercise].map(([id, sets]) => [id, findBests<Lift>(sets)]));
}

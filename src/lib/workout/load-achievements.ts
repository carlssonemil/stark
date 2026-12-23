import type { NeonPostgrestClient } from "@neon/postgrest-js";

import { dayKey } from "@/lib/dates";
import { fetchAll } from "@/lib/db/fetch-all";
import { PREFERENCE_COLUMNS, readPreferences } from "@/lib/preferences";
import { findAchievements, type AchievementWorkout, type Lift } from "./achievements";

type Row = {
  id: string;
  started_at: string;
  ended_at: string | null;
  total_volume: number | null;
  session_exercises: {
    exercise_id: string;
    exercises: { name: string; tracking_type: string | null } | null;
    sets: { weight: number; reps: number }[];
  }[];
};

/**
 * Every finished workout, oldest first. With `exerciseIds`, only those exercises
 * come along, which is much less to load. Rejects when it can't be loaded.
 */
export async function loadAchievementWorkouts(
  db: NeonPostgrestClient,
  userId: string,
  timeZone: string,
  exerciseIds?: string[],
): Promise<AchievementWorkout[]> {
  const rows = await fetchAll<Row>(async (from, to) => {
    const all = db
      .from("workout_sessions")
      .select(
        `id, started_at, ended_at, total_volume,
         session_exercises(exercise_id, exercises(name, tracking_type), sets(weight, reps))`,
      )
      .eq("user_id", userId)
      .eq("status", "completed")
      .eq("session_exercises.sets.is_warmup", false)
      .not("session_exercises.sets.completed_at", "is", null);
    // These filters leave out exercises and sets, never whole workouts.
    const query = exerciseIds ? all.in("session_exercises.exercise_id", exerciseIds) : all;
    const { data, error } = await query.order("started_at").order("id").range(from, to);
    return { data: data as unknown as Row[] | null, error };
  });

  return rows.map((row) => ({
    id: row.id,
    day: dayKey(row.started_at, timeZone),
    lifted: Number(row.total_volume ?? 0),
    minutes: row.ended_at ? Math.max(0, (Date.parse(row.ended_at) - Date.parse(row.started_at)) / 60_000) : 0,
    lifts: row.session_exercises.flatMap(({ exercise_id, exercises: exercise, sets }): Lift[] => {
      const done = sets.filter((s) => s.reps > 0);
      if (!exercise || (exercise.tracking_type ?? "weight_reps") !== "weight_reps" || done.length === 0) return [];
      return [{ exerciseId: exercise_id, name: exercise.name, weight: Math.max(...done.map((s) => Number(s.weight))) }];
    }),
  }));
}

/** What you've earned and what's next. Rejects when it can't be loaded. */
export async function loadAchievements(db: NeonPostgrestClient, userId: string, timeZone: string, today: string) {
  const [workouts, { data: profile }] = await Promise.all([
    loadAchievementWorkouts(db, userId, timeZone),
    db.from("profiles").select(PREFERENCE_COLUMNS).eq("id", userId).maybeSingle().throwOnError(),
  ]);
  const unit = readPreferences(profile).weightUnit;
  return { ...findAchievements(workouts, unit, today), unit };
}

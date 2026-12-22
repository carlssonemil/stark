import type { NeonPostgrestClient } from "@neon/postgrest-js";
import { dayKey } from "@/lib/dates";
import { fetchAll } from "@/lib/db/fetch-all";
import type { TrackingType } from "@/stores/workout-store";
import {
  exerciseBests,
  exerciseSeries,
  isDone,
  measureFor,
  topExercises,
  type ExerciseBest,
  type ExerciseSession,
  type Measure,
  type Period,
  type Point,
  type ProgressSet,
  type ProgressWorkout,
} from "./progress";

export type ExerciseProgress = {
  id: string;
  name: string;
  muscle: string;
  equipment: string;
  trackingType: TrackingType;
  measure: Measure;
  points: Point[];
  /** The heaviest weight the last time. */
  lastWeight: number;
  bests: ExerciseBest[];
};

export type Progress = {
  workouts: ProgressWorkout[];
  /** Every exercise you've done. */
  exercises: ExerciseProgress[];
  /** Ids, most trained first. */
  top: Record<Period, string[]>;
};

type SetRow = {
  weight: number; reps: number; duration_seconds: number | null; is_warmup: boolean; completed_at: string | null;
};

export const toProgressSet = (s: SetRow): ProgressSet => ({
  weight: Number(s.weight),
  reps: s.reps,
  durationSeconds: s.duration_seconds,
  isWarmup: s.is_warmup,
  completed: s.completed_at !== null,
});

type WorkoutRow = {
  started_at: string;
  ended_at: string | null;
  rating: number | null;
  session_exercises: {
    exercises: { id: string; name: string; muscle_group: string; equipment: string; tracking_type: TrackingType | null } | null;
    sets: SetRow[];
  }[];
};

/** Everything you've trained, boiled down to what Progress shows. Rejects when it can't be loaded. */
export async function loadProgress(db: NeonPostgrestClient, userId: string, timeZone: string, today: string): Promise<Progress> {
  const rows = await fetchAll<WorkoutRow>(async (from, to) => {
    const { data, error } = await db
      .from("workout_sessions")
      .select(
        `started_at, ended_at, rating,
         session_exercises(exercises(id, name, muscle_group, equipment, tracking_type),
           sets(weight, reps, duration_seconds, is_warmup, completed_at))`,
      )
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("started_at")
      .order("id")
      .range(from, to);
    return { data: data as unknown as WorkoutRow[] | null, error };
  });

  const about = new Map<string, NonNullable<WorkoutRow["session_exercises"][number]["exercises"]>>();
  const history: ExerciseSession[] = [];
  const workouts = rows.map((row): ProgressWorkout => {
    const day = dayKey(row.started_at, timeZone);
    const setsByMuscle: Record<string, number> = {};
    let lifted = 0;
    for (const { exercises: exercise, sets: setRows } of row.session_exercises) {
      const sets = setRows.map(toProgressSet).filter(isDone);
      if (!exercise || sets.length === 0) continue;
      about.set(exercise.id, exercise);
      history.push({ exerciseId: exercise.id, day, sets });
      setsByMuscle[exercise.muscle_group] = (setsByMuscle[exercise.muscle_group] ?? 0) + sets.length;
      lifted += sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
    }
    const minutes = row.ended_at ? Math.max(0, (Date.parse(row.ended_at) - Date.parse(row.started_at)) / 60_000) : 0;
    return { day, lifted, minutes, rating: row.rating, setsByMuscle };
  });

  const byExercise = Map.groupBy(history, (h) => h.exerciseId);
  const exercises = [...about.values()].map((exercise): ExerciseProgress => {
    const done = byExercise.get(exercise.id)!;
    const trackingType = exercise.tracking_type ?? "weight_reps";
    const measure = measureFor(trackingType, done);
    return {
      id: exercise.id,
      name: exercise.name,
      muscle: exercise.muscle_group,
      equipment: exercise.equipment,
      trackingType,
      measure,
      points: exerciseSeries(done, measure),
      lastWeight: exerciseSeries(done, "heaviest").at(-1)?.value ?? 0,
      bests: exerciseBests(done, trackingType),
    };
  });

  const top = (period: Period) => topExercises(history, period, today, Infinity);
  return { workouts, exercises, top: { "4w": top("4w"), "12w": top("12w"), "6m": top("6m"), all: top("all") } };
}

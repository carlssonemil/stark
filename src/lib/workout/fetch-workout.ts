import type { NeonPostgrestClient } from "@neon/postgrest-js";
import type { TrackingType } from "@/stores/workout-store";

export type FinishedSetDetail = {
  id: string;
  setNumber: number;
  weight: number;
  reps: number;
  rir: number | null;
  isWarmup: boolean;
  durationSeconds: number | null;
  distance: number | null;
  incline: number | null;
};

export type WorkoutDetailExercise = {
  /** The exercise's place in this workout. */
  id: string;
  exerciseId: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  trackingType: TrackingType;
  order: number;
  supersetGroup: number | null;
  /** Working sets, finished or not. */
  planned: number;
  /** Only the finished ones, warm-ups first. */
  sets: FinishedSetDetail[];
};

/** A workout to look back on. */
export type WorkoutDetail = {
  id: string;
  templateId: string | null;
  /** The template's name, or null for a workout without one. */
  name: string | null;
  status: "active" | "completed";
  startedAt: string;
  endedAt: string | null;
  rating: number | null;
  note: string | null;
  /** Only those with at least one finished set. */
  exercises: WorkoutDetailExercise[];
};

/** What `detailFromRow` needs from `session_exercises`. */
export const DETAIL_COLUMNS =
  "id, exercise_id, order, superset_group, exercises(name, muscle_group, equipment, tracking_type), sets(id, set_number, weight, reps, rir, is_warmup, duration_seconds, distance, incline, completed_at)";

type DetailRow = {
  id: string;
  exercise_id: string;
  order: number;
  superset_group: number | null;
  exercises: unknown;
  sets: {
    id: string; set_number: number; weight: number; reps: number; rir: number | null; is_warmup: boolean;
    duration_seconds: number | null; distance: number | null; incline: number | null; completed_at: string | null;
  }[];
};

export function detailFromRow(se: DetailRow): WorkoutDetailExercise {
  const exercise = se.exercises as {
    name: string; muscle_group: string; equipment: string; tracking_type: TrackingType | null;
  } | null;
  return {
    id: se.id,
    exerciseId: se.exercise_id,
    name: exercise?.name ?? "",
    muscleGroup: exercise?.muscle_group ?? "",
    equipment: exercise?.equipment ?? "",
    trackingType: exercise?.tracking_type ?? "weight_reps",
    order: se.order,
    supersetGroup: se.superset_group,
    planned: se.sets.filter((s) => !s.is_warmup).length,
    sets: se.sets
      .filter((s) => s.completed_at !== null)
      .toSorted((a, b) => Number(b.is_warmup) - Number(a.is_warmup) || a.set_number - b.set_number)
      .map((s) => ({
        id: s.id,
        setNumber: s.set_number,
        weight: Number(s.weight),
        reps: s.reps,
        rir: s.rir,
        isWarmup: s.is_warmup,
        durationSeconds: s.duration_seconds,
        distance: s.distance,
        incline: s.incline,
      })),
  };
}

/** Null when there is no such workout. Throws when it can't be loaded. */
export async function fetchWorkout(
  id: string,
  userId: string,
  db: NeonPostgrestClient,
): Promise<WorkoutDetail | null> {
  const { data: row } = await db
    .from("workout_sessions")
    .select(
      `id, template_id, status, started_at, ended_at, rating, rating_comment, workout_templates(name),
       session_exercises(${DETAIL_COLUMNS})`,
    )
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle()
    .throwOnError();
  if (!row) return null;

  const exercises = row.session_exercises
    .map(detailFromRow)
    .filter((e) => e.sets.length > 0)
    .toSorted((a, b) => a.order - b.order);

  return {
    id: row.id,
    templateId: row.template_id,
    name: (row.workout_templates as unknown as { name: string } | null)?.name ?? null,
    status: row.status,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    rating: row.rating,
    note: row.rating_comment,
    exercises,
  };
}

export const workingSetsOf = (workout: Pick<WorkoutDetail, "exercises">) =>
  workout.exercises.flatMap((e) => e.sets).filter((s) => !s.isWarmup);

export const workoutVolume = (workout: Pick<WorkoutDetail, "exercises">) =>
  workingSetsOf(workout).reduce((sum, s) => sum + s.weight * s.reps, 0);

export const workoutSeconds = ({ startedAt, endedAt }: Pick<WorkoutDetail, "startedAt" | "endedAt">) =>
  endedAt ? Math.max(0, (Date.parse(endedAt) - Date.parse(startedAt)) / 1000) : 0;

/** How much of each exercise was done, for the bar at the top. */
export const workoutSegments = (workout: WorkoutDetail) =>
  workout.exercises.map((e) => ({
    done: e.planned ? e.sets.filter((s) => !s.isWarmup).length / e.planned : 1,
  }));

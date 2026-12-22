import type { ExerciseRow, TrackingType, WorkoutExercise } from "@/stores/workout-store";

/** What `exerciseFromRow` needs from `session_exercises`. */
export const SESSION_EXERCISE_COLUMNS =
  "id, exercise_id, order, superset_group, rest_seconds, progression_increment, is_maxed_out, exercises(id, name, muscle_group, equipment, tracking_type), sets(id, set_number, weight, reps, rir, is_warmup, duration_seconds, distance, incline, completed_at)";

type SessionExerciseRow = {
  id: string;
  exercise_id: string;
  order: number;
  superset_group: number | null;
  rest_seconds: number | null;
  progression_increment: number | null;
  is_maxed_out: boolean | null;
  exercises: unknown;
  sets: {
    id: string;
    set_number: number;
    weight: number;
    reps: number;
    rir: number | null;
    is_warmup: boolean;
    duration_seconds: number | null;
    distance: number | null;
    incline: number | null;
    completed_at: string | null;
  }[];
};

/** An exercise in an active workout, as the database has it. */
export function exerciseFromRow(se: SessionExerciseRow): WorkoutExercise {
  const exercise = se.exercises as ExerciseRow | null;
  return {
    sessionExerciseId: se.id,
    exerciseId: se.exercise_id,
    name: exercise?.name ?? "",
    muscleGroup: exercise?.muscle_group ?? "",
    equipment: exercise?.equipment ?? "",
    trackingType: (exercise?.tracking_type ?? "weight_reps") as TrackingType,
    order: se.order,
    supersetGroup: se.superset_group,
    restSeconds: se.rest_seconds ?? 120,
    progressionIncrement: se.progression_increment ?? 2.5,
    isMaxedOut: se.is_maxed_out ?? false,
    sets: se.sets
      .toSorted((a, b) =>
        a.is_warmup !== b.is_warmup ? (a.is_warmup ? -1 : 1) : a.set_number - b.set_number
      )
      .map((s) => ({
        localId: s.id,
        dbId: s.id,
        setNumber: s.set_number,
        weight: s.weight,
        reps: s.reps,
        rir: s.rir,
        isWarmup: s.is_warmup,
        completed: s.completed_at !== null,
        completedAt: s.completed_at,
        durationSeconds: s.duration_seconds ?? null,
        distance: s.distance ?? null,
        incline: s.incline ?? null,
      })),
    previousSets: null,
  };
}

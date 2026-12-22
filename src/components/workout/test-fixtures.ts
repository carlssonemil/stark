import type { WorkoutExercise, WorkoutSet } from "@/stores/workout-store";

/** Working sets with ids "b1", "b2" and so on. The first `done` are finished. */
export const sets = (id: string, count: number, extra: Partial<WorkoutSet>, done = 0): WorkoutSet[] =>
  Array.from({ length: count }, (_, i) => ({
    localId: `${id}${i + 1}`, dbId: `${id}${i + 1}`, setNumber: i + 1, weight: 0, reps: 0, rir: null, isWarmup: false,
    completed: i < done, completedAt: i < done ? new Date(Date.now() - 60_000 + i).toISOString() : null,
    durationSeconds: null, distance: null, incline: null, ...extra,
  }));

export const exercise = (id: string, name: string, list: WorkoutSet[], extra: Partial<WorkoutExercise> = {}) =>
  ({
    sessionExerciseId: id, exerciseId: `e-${id}`, name, muscleGroup: "chest", equipment: "barbell",
    trackingType: "weight_reps", order: 0, supersetGroup: null, restSeconds: 90, progressionIncrement: 2.5,
    isMaxedOut: false, previousSets: null, sets: list, ...extra,
  }) as WorkoutExercise;

export const bench = (done = 0) => exercise("bench", "Bench Press", sets("b", 4, { weight: 82.5, reps: 8 }, done));
export const squat = (done = 0) => exercise("squat", "Squat", sets("q", 3, { weight: 100, reps: 5 }, done));
export const plank = () =>
  exercise("plank", "Plank", sets("p", 3, { durationSeconds: 60 }), { trackingType: "duration" });
export const pair = () => [
  exercise("fly", "Cable Fly", sets("f", 3, { weight: 20, reps: 12 }), { supersetGroup: 1 }),
  exercise("push", "Triceps Pushdown", sets("t", 3, { weight: 35, reps: 12 }), { supersetGroup: 1 }),
];

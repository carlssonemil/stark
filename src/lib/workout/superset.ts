import type { WorkoutExercise } from "@/stores/workout-store";

// Groups exercises into a superset and makes them adjacent: the first id stays
// put and the others move directly below it, in the order given.
export function groupExercises(
  exercises: WorkoutExercise[],
  ids: string[],
  supersetGroup: number
): WorkoutExercise[] {
  const [anchorId, ...movedIds] = ids;
  const moved = movedIds.flatMap((id) => exercises.filter((e) => e.sessionExerciseId === id));

  return exercises
    .filter((e) => !movedIds.includes(e.sessionExerciseId))
    .flatMap((e) =>
      e.sessionExerciseId === anchorId
        ? [e, ...moved].map((m) => ({ ...m, supersetGroup }))
        : [e]
    )
    .map((e, order) => ({ ...e, order }));
}

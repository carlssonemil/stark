import { fuzzySearch } from "@/lib/fuzzy-search";

export type PickedExercise = {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string;
  tracking_type: string;
};

/** How many workouts each exercise has been in, by id. */
export type ExerciseCounts = Record<string, number>;

/** Best match first when searching. Otherwise the same muscle, then what you do most, then A to Z. */
export function orderExercises(
  exercises: PickedExercise[],
  counts: ExerciseCounts,
  { muscle, query }: { muscle?: string; query?: string },
): PickedExercise[] {
  const ordered = exercises.toSorted(
    (a, b) =>
      Number(b.muscle_group === muscle) - Number(a.muscle_group === muscle) ||
      (counts[b.id] ?? 0) - (counts[a.id] ?? 0) ||
      a.name.localeCompare(b.name),
  );
  return query?.trim() ? fuzzySearch(ordered, query, (e) => [e.name, e.muscle_group, e.equipment]) : ordered;
}

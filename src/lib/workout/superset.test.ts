import { describe, expect, it } from "vitest";
import type { WorkoutExercise } from "@/stores/workout-store";
import { groupExercises } from "./superset";

const list = (...ids: string[]) =>
  ids.map((id, order) => ({ sessionExerciseId: id, order, supersetGroup: null }) as WorkoutExercise);
const summary = (exercises: WorkoutExercise[]) =>
  exercises.map((e) => [e.sessionExerciseId, e.order, e.supersetGroup]);

describe("groupExercises", () => {
  it("moves a later exercise up to sit below the anchor", () => {
    expect(summary(groupExercises(list("a", "b", "c", "d"), ["a", "d"], 1))).toEqual([
      ["a", 0, 1], ["d", 1, 1], ["b", 2, null], ["c", 3, null],
    ]);
  });

  it("moves an earlier exercise down to sit below the anchor", () => {
    expect(summary(groupExercises(list("a", "b", "c", "d"), ["c", "a"], 2))).toEqual([
      ["b", 0, null], ["c", 1, 2], ["a", 2, 2], ["d", 3, null],
    ]);
  });

  it("keeps the order when they are already adjacent", () => {
    expect(summary(groupExercises(list("a", "b", "c"), ["a", "b"], 1))).toEqual([
      ["a", 0, 1], ["b", 1, 1], ["c", 2, null],
    ]);
  });
});

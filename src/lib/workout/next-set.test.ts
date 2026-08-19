import { describe, expect, it } from "vitest";
import { resolveNextSet, formatNextSetLabel, formatSetDuration } from "./next-set";
import type { WorkoutExercise } from "@/stores/workout-store";

function makeExercise(overrides: Partial<WorkoutExercise> = {}): WorkoutExercise {
  return {
    sessionExerciseId: "ex-1",
    exerciseId: "bench",
    name: "Bench Press",
    muscleGroup: "chest",
    equipment: "barbell",
    trackingType: "weight_reps",
    order: 0,
    supersetGroup: null,
    restSeconds: 90,
    progressionIncrement: 2.5,
    isMaxedOut: false,
    sets: [],
    previousSets: null,
    ...overrides,
  };
}

function makeSet(setNumber: number, localId: string, isWarmup = false) {
  return {
    localId,
    supabaseId: null,
    setNumber,
    weight: 0,
    reps: 0,
    rir: null,
    isWarmup,
    completed: false,
    durationSeconds: null,
    distance: null,
    incline: null,
  };
}

describe("resolveNextSet", () => {
  it("returns the next set in the same exercise when there is no superset", () => {
    const exercise = makeExercise({
      sets: [makeSet(1, "s1"), makeSet(2, "s2"), makeSet(3, "s3")],
    });
    const result = resolveNextSet(exercise, [exercise], "s1");
    expect(result?.exercise.sessionExerciseId).toBe("ex-1");
    expect(result?.set.localId).toBe("s2");
  });

  it("returns null when the completed set is the last one", () => {
    const exercise = makeExercise({ sets: [makeSet(1, "s1"), makeSet(2, "s2")] });
    expect(resolveNextSet(exercise, [exercise], "s2")).toBeNull();
  });

  it("returns null when the completed set can't be found", () => {
    const exercise = makeExercise({ sets: [makeSet(1, "s1")] });
    expect(resolveNextSet(exercise, [exercise], "missing")).toBeNull();
  });

  it("resolves to the first exercise in the superset group for the next round", () => {
    const first = makeExercise({
      sessionExerciseId: "ex-a",
      name: "Squat",
      order: 0,
      supersetGroup: 1,
      sets: [makeSet(1, "a1"), makeSet(2, "a2")],
    });
    const last = makeExercise({
      sessionExerciseId: "ex-b",
      name: "Lunge",
      order: 1,
      supersetGroup: 1,
      sets: [makeSet(1, "b1"), makeSet(2, "b2")],
    });
    // Completing round 1 of the last exercise in the group should point at
    // round 2 of the first exercise in the group, not round 2 of `last`.
    const result = resolveNextSet(last, [first, last], "b1");
    expect(result?.exercise.sessionExerciseId).toBe("ex-a");
    expect(result?.set.localId).toBe("a2");
  });
});

describe("formatNextSetLabel", () => {
  it("shows the set's own current-session weight and reps for weight_reps exercises", () => {
    const exercise = makeExercise();
    const set = { ...makeSet(1, "s1"), weight: 30, reps: 6 };
    expect(formatNextSetLabel(exercise, set, "kg")).toBe("Bench Press — 30kg × 6");
  });

  it("ignores previous session data even when the current set has its own value", () => {
    const exercise = makeExercise({
      previousSets: [{ weight: 80, reps: 8, rir: 1, durationSeconds: null, distance: null, incline: null }],
    });
    const set = { ...makeSet(1, "s1"), weight: 30, reps: 6 };
    expect(formatNextSetLabel(exercise, set, "kg")).toBe("Bench Press — 30kg × 6");
  });

  it("shows a generic prompt when the set has no weight yet, ignoring previous session data", () => {
    const exercise = makeExercise({
      previousSets: [{ weight: 80, reps: 8, rir: 1, durationSeconds: null, distance: null, incline: null }],
    });
    const set = makeSet(2, "s2");
    expect(formatNextSetLabel(exercise, set, "kg")).toBe("Bench Press — Time for next set!");
  });

  it("shows the set's own current-session duration for duration exercises", () => {
    const exercise = makeExercise({ trackingType: "duration", name: "Plank" });
    const set = { ...makeSet(1, "s1"), durationSeconds: 60 };
    expect(formatNextSetLabel(exercise, set, "kg")).toBe("Plank — 1m");
  });

  it("shows a generic prompt when the set has no duration yet, ignoring previous session data", () => {
    const exercise = makeExercise({
      trackingType: "duration",
      name: "Plank",
      previousSets: [{ weight: 0, reps: 0, rir: null, durationSeconds: 45, distance: null, incline: null }],
    });
    const set = makeSet(1, "s1");
    expect(formatNextSetLabel(exercise, set, "kg")).toBe("Plank — Time for next set!");
  });

  it("labels the next set as a warm-up when applicable", () => {
    const exercise = makeExercise();
    const set = makeSet(0, "w1", true);
    expect(formatNextSetLabel(exercise, set, "kg")).toBe("Bench Press — warm-up");
  });
});

describe("formatSetDuration", () => {
  it("formats sub-minute durations as seconds", () => {
    expect(formatSetDuration(45)).toBe("45s");
  });

  it("formats whole minutes without seconds", () => {
    expect(formatSetDuration(120)).toBe("2m");
  });

  it("formats mixed minutes and seconds", () => {
    expect(formatSetDuration(95)).toBe("1:35");
  });
});

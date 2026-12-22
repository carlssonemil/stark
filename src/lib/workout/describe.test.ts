import { describe, expect, it } from "vitest";
import type { PreviousSet, WorkoutExercise, WorkoutSet } from "@/stores/workout-store";
import { changeToday, describeItem, describeSet, lastTime } from "./describe";
import { getItems } from "./items";

const KG = { weightUnit: "kg", distanceUnit: "km" } as const;
const set = (extra: Partial<WorkoutSet>) =>
  ({ weight: 0, reps: 0, durationSeconds: null, distance: null, incline: null, ...extra }) as WorkoutSet;
const plain = (text: string | null) => text?.replaceAll("\u00a0", " ") ?? null;

describe("describeSet", () => {
  it("describes every kind of set", () => {
    expect(plain(describeSet("weight_reps", set({ weight: 82.5, reps: 8 }), KG))).toBe("82.5 kg × 8");
    expect(plain(describeSet("weight_reps", set({ reps: 1 }), KG))).toBe("1 rep");
    expect(plain(describeSet("duration", set({ durationSeconds: 65 }), KG))).toBe("1:05");
    expect(plain(describeSet("cardio", set({ durationSeconds: 720, distance: 2100, incline: 4 }), KG)))
      .toBe("12:00, 2.1 km at 4%");
    expect(plain(describeSet("cardio", set({ durationSeconds: 720, incline: 4 }), KG))).toBe("12:00 at 4%");
  });

  it("uses your units", () => {
    const miles = { weightUnit: "lbs", distanceUnit: "mi" } as const;
    expect(plain(describeSet("weight_reps", set({ weight: 1247.5, reps: 8 }), miles))).toBe("1,247.5 lbs × 8");
    expect(plain(describeSet("cardio", set({ durationSeconds: 720, distance: 3218.688 }), miles))).toBe("12:00, 2 mi");
  });

  it("is empty when nothing is planned", () => {
    expect(describeSet("weight_reps", set({}), KG)).toBe("");
    expect(describeSet("duration", set({}), KG)).toBe("");
  });
});

it("tells what you did last time", () => {
  expect(plain(lastTime("weight_reps", set({ weight: 80, reps: 8 }), KG))).toBe("Last time 80 kg for 8");
  expect(plain(lastTime("duration", set({ durationSeconds: 50 }), KG))).toBe("Last time 0:50");
});

describe("changeToday", () => {
  const change = (now: Partial<WorkoutSet>, before: Partial<PreviousSet>, isMaxedOut = false) =>
    plain(changeToday({ isMaxedOut } as WorkoutExercise, set(now), set(before), "kg"));

  it("says what's harder than last time", () => {
    expect(change({ weight: 82.5, reps: 8 }, { weight: 80, reps: 8 })).toBe("Up 2.5 kg today");
    expect(change({ weight: 80, reps: 9 }, { weight: 80, reps: 8 })).toBe("One more rep today");
    expect(change({ weight: 80, reps: 10 }, { weight: 80, reps: 8 })).toBe("2 more reps today");
    expect(change({ weight: 80, reps: 9 }, { weight: 80, reps: 8 }, true)).toBe("Heaviest you have, so add reps");
  });

  it("never points out that you're doing less", () => {
    expect(change({ weight: 70, reps: 8 }, { weight: 80, reps: 8 })).toBeNull();
    expect(change({ weight: 80, reps: 8 }, { weight: 80, reps: 8 })).toBeNull();
  });
});

describe("describeItem", () => {
  const item = (sets: Partial<WorkoutSet>[], extra: Partial<WorkoutExercise> = {}) => ({
    sessionExerciseId: "a", name: "Bench Press", trackingType: "weight_reps", supersetGroup: null,
    sets: sets.map(set), ...extra,
  }) as WorkoutExercise;

  it("sums up what's left to do", () => {
    const four = Array(4).fill({ weight: 82.5, reps: 8 });
    expect(plain(describeItem(getItems([item([{ isWarmup: true, weight: 40, reps: 8 }, ...four])])[0], KG)))
      .toBe("4 × 8 at 82.5 kg");
    expect(plain(describeItem(getItems([item(Array(3).fill({ reps: 12 }))])[0], KG))).toBe("3 × 12");
    expect(plain(describeItem(getItems([item([{}])])[0], KG))).toBe("1 set");
    const pair = [1, 2].map((n) => item(four, { sessionExerciseId: `${n}`, supersetGroup: 1 }));
    expect(plain(describeItem(getItems(pair)[0], KG))).toBe("Superset, 4 rounds");
  });
});
